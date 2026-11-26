import os
import sys
import tempfile
import pytest

# Ensure backend directory is importable
BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


@pytest.fixture()
def client(tmp_path, monkeypatch):
    db_file = str(tmp_path / "test_agrosage.db")
    monkeypatch.setenv("AGROSAGE_DB_PATH", db_file)
    monkeypatch.setenv("AGROSAGE_DISABLE_BG", "1")

    # Reload config & app modules cleanly per test DB
    import importlib
    import config
    importlib.reload(config)
    config.Config.DB_PATH = db_file

    import database
    importlib.reload(database)

    import app as app_mod
    importlib.reload(app_mod)

    flask_app = app_mod.create_app(start_background=False)
    flask_app.config["TESTING"] = True
    with flask_app.test_client() as test_client:
        yield test_client


def test_dashboard_and_demo_mode(client):
    res = client.get("/api/dashboard")
    assert res.status_code == 200
    data = res.get_json()
    assert data["mode"] == "DEMO"
    assert data["reading"]["soil_moisture"] is not None
    assert data["advisor"]["engine_type"] == "RULE_BASED"
    assert len(data["advisor"]["safety_checks"]) == 6


def test_esp32_live_ingest_and_pump_ack_flow(client):
    # Switch to LIVE mode
    res = client.post("/api/mode", json={"mode": "LIVE"})
    assert res.status_code == 200

    # Before ESP32 posts, LIVE dashboard shows no reading (never mixes DEMO readings!)
    dash = client.get("/api/dashboard").get_json()
    assert dash["mode"] == "LIVE"
    assert dash["reading"]["soil_moisture"] is None

    # ESP32 sends valid reading with low soil moisture (28% < 35% threshold) & safe tank (80%)
    post_res = client.post(
        "/api/sensor-data",
        json={
            "device_id": "AGROSAGE_ESP32_01",
            "soil_moisture": 28,
            "temperature": 30.2,
            "humidity": 62,
            "water_level": 80,
            "pump_status": False,
        },
    )
    assert post_res.status_code == 200
    assert post_res.get_json()["is_valid"] is True

    dash = client.get("/api/dashboard").get_json()
    assert dash["device"]["connection_status"] == "connected"
    assert dash["reading"]["soil_moisture"] == 28
    assert dash["advisor"]["action_code"] == "IRRIGATE_NOW"

    # Request pump ON -> must stay PENDING and pump_status MUST remain False until ack!
    cmd_res = client.post("/api/pump-control", json={"device_id": "AGROSAGE_ESP32_01", "command": "ON"})
    assert cmd_res.status_code == 202
    cmd_id = cmd_res.get_json()["command_id"]

    dash_before_ack = client.get("/api/dashboard").get_json()
    assert dash_before_ack["device"]["pump_status"] is False
    assert dash_before_ack["pending_command"]["command_id"] == cmd_id

    # ESP32 polls command
    poll_res = client.get("/api/pump-command?device_id=AGROSAGE_ESP32_01").get_json()
    assert poll_res["has_command"] is True
    assert poll_res["command"]["command"] == "ON"

    # ESP32 sends hardware acknowledgement
    ack_res = client.post(
        "/api/pump-ack",
        json={
            "device_id": "AGROSAGE_ESP32_01",
            "command_id": cmd_id,
            "applied": True,
            "pump_status": True,
            "message": "Relay ON confirmed",
        },
    )
    assert ack_res.status_code == 200
    assert ack_res.get_json()["pump_status"] is True

    dash_after_ack = client.get("/api/dashboard").get_json()
    assert dash_after_ack["device"]["pump_status"] is True

    # Stop pump & ack -> verify SQLite irrigation history & CSV export
    stop_res = client.post("/api/pump-control", json={"device_id": "AGROSAGE_ESP32_01", "command": "OFF"})
    stop_id = stop_res.get_json()["command_id"]
    client.post(
        "/api/pump-ack",
        json={"device_id": "AGROSAGE_ESP32_01", "command_id": stop_id, "applied": True, "pump_status": False},
    )

    hist = client.get("/api/history?mode=LIVE").get_json()
    assert len(hist["sessions"]) == 1
    assert hist["sessions"][0]["moisture_before"] == 28
    assert hist["sessions"][0]["flow_sensor_connected"] == 0

    csv_res = client.get("/api/history/export?mode=LIVE")
    assert csv_res.status_code == 200
    assert "No (Estimated)" in csv_res.get_data(as_text=True)


def test_safety_interlocks_empty_tank_and_sensor_fault(client):
    client.post("/api/mode", json={"mode": "LIVE"})

    # 1. Empty tank blocks pump ON
    client.post(
        "/api/sensor-data",
        json={
            "device_id": "AGROSAGE_ESP32_01",
            "soil_moisture": 20,
            "temperature": 31,
            "humidity": 60,
            "water_level": 8,  # below min_tank_level 15%
            "pump_status": False,
        },
    )
    blocked = client.post("/api/pump-control", json={"device_id": "AGROSAGE_ESP32_01", "command": "ON"})
    assert blocked.status_code == 400
    assert "STOP_TANK_EMPTY" in blocked.get_json()["error"]

    # 2. Invalid sensor blocks pump ON and logs SENSOR_FAILURE alert
    bad_ingest = client.post(
        "/api/sensor-data",
        json={
            "device_id": "AGROSAGE_ESP32_01",
            "soil_moisture": 150,  # invalid
            "temperature": -999,   # DHT22 error
            "humidity": 60,
            "water_level": 80,
            "pump_status": False,
        },
    )
    assert bad_ingest.status_code == 200
    assert bad_ingest.get_json()["is_valid"] is False

    blocked_fault = client.post("/api/pump-control", json={"device_id": "AGROSAGE_ESP32_01", "command": "ON"})
    assert blocked_fault.status_code == 400
    assert "STOP_SENSOR_FAULT" in blocked_fault.get_json()["error"]

    alerts = client.get("/api/alerts").get_json()["alerts"]
    assert any(a["alert_type"] == "SENSOR_FAILURE" for a in alerts)

    # 3. Emergency stop is never blocked
    em_stop = client.post(
        "/api/pump-control",
        json={"device_id": "AGROSAGE_ESP32_01", "command": "OFF", "emergency": True},
    )
    assert em_stop.status_code == 202


def test_rain_delay_sufficient_moisture_settings_and_ack_timeout(client, monkeypatch):
    from datetime import datetime, timezone, timedelta
    import services.weather_service as ws
    from database import db_session
    from services.esp32_service import check_timeouts_and_safety

    # Update settings
    put_res = client.put(
        "/api/settings",
        json={
            "soil_moisture_threshold": 40,
            "max_pump_runtime_minutes": 10,
            "min_tank_level": 20,
            "weather_location": "Coimbatore",
            "weather_api_key": "secret_demo_key_123",
            "irrigation_control_mode": "AUTO",
        },
    )
    assert put_res.status_code == 200
    assert put_res.get_json()["weather_api_key"] == "********"
    assert put_res.get_json()["soil_moisture_threshold"] == 40

    client.post("/api/mode", json={"mode": "LIVE"})

    # Test heavy rain forecast delays irrigation even if soil is dry
    monkeypatch.setattr(
        ws,
        "get_weather_data",
        lambda settings: {
            "location": "Coimbatore",
            "source": "DEMO_WEATHER",
            "current": {
                "temperature": 27.0,
                "humidity": 82.0,
                "rain_probability": 75,
                "wind_speed": 14.0,
                "expected_rain_mm": 8.5,
                "condition": "Heavy Rain Expected",
            },
            "forecast": [],
        },
    )
    import services.esp32_service as esp_svc
    import routes.api as api_mod
    monkeypatch.setattr(esp_svc, "get_weather_data", ws.get_weather_data)
    monkeypatch.setattr(api_mod, "get_weather_data", ws.get_weather_data)

    client.post(
        "/api/sensor-data",
        json={
            "device_id": "AGROSAGE_ESP32_01",
            "soil_moisture": 25,
            "temperature": 27.0,
            "humidity": 82.0,
            "water_level": 75,
            "pump_status": False,
        },
    )
    adv_rain = client.get("/api/advisor").get_json()
    assert adv_rain["action_code"] == "DELAY_RAIN"
    assert adv_rain["should_irrigate"] is False

    # Clear weather + sufficient soil moisture -> NO_IRRIGATION
    clear_weather = lambda settings: {
        "location": "Coimbatore",
        "source": "DEMO_WEATHER",
        "current": {
            "temperature": 29.0,
            "humidity": 65.0,
            "rain_probability": 10,
            "wind_speed": 8.0,
            "expected_rain_mm": 0.0,
            "condition": "Clear Sky",
        },
        "forecast": [],
    }
    monkeypatch.setattr(ws, "get_weather_data", clear_weather)
    monkeypatch.setattr(esp_svc, "get_weather_data", clear_weather)
    monkeypatch.setattr(api_mod, "get_weather_data", clear_weather)
    client.post(
        "/api/sensor-data",
        json={
            "device_id": "AGROSAGE_ESP32_01",
            "soil_moisture": 55,
            "temperature": 29.0,
            "humidity": 65.0,
            "water_level": 75,
            "pump_status": False,
        },
    )
    adv_ok = client.get("/api/advisor").get_json()
    assert adv_ok["action_code"] == "NO_IRRIGATION"
    assert adv_ok["should_irrigate"] is False

    # Command timeout test
    cmd_res = client.post("/api/pump-control", json={"device_id": "AGROSAGE_ESP32_01", "command": "ON"})
    cmd_id = cmd_res.get_json()["command_id"]
    past_iso = (datetime.now(timezone.utc) - timedelta(seconds=30)).isoformat()
    with db_session() as conn:
        conn.execute("UPDATE pump_commands SET requested_at = ? WHERE command_id = ?", (past_iso, cmd_id))

    check_timeouts_and_safety()
    cmd_status = client.get(f"/api/pump-control/{cmd_id}").get_json()
    assert cmd_status["status"] == "TIMEOUT"
    alerts = client.get("/api/alerts").get_json()["alerts"]
    assert any(a["alert_type"] == "PUMP_ACK_TIMEOUT" for a in alerts)
