import csv
import io
import json
import time
from flask import Blueprint, Response, jsonify, request, stream_with_context
from config import Config
from database import db_session, get_all_settings, update_settings_values
from ai.irrigation_advisor import advisor_engine
from services.weather_service import get_weather_data
from services.alert_service import acknowledge_alert, list_alerts
from services.esp32_service import (
    acknowledge_pump_command,
    apply_pump_state_change,
    get_command_status,
    get_device_info,
    get_latest_reading,
    get_pending_command,
    get_reading_history,
    ingest_esp32_sensor_data,
    request_pump_command,
)

api_bp = Blueprint("api", __name__, url_prefix="/api")


def build_dashboard_snapshot() -> dict:
    settings = get_all_settings()
    mode = settings["mode"]
    device = get_device_info()
    weather = get_weather_data(settings)
    reading = get_latest_reading(mode)

    if not reading:
        reading = {
            "device_id": Config.ESP32_DEVICE_ID,
            "mode": mode,
            "soil_moisture": None,
            "temperature": None,
            "humidity": None,
            "water_level": None,
            "battery_voltage": None,
            "battery_current": None,
            "battery_level": None,
            "npk_n": None,
            "npk_p": None,
            "npk_k": None,
            "pump_status": False,
            "sensor_status": device.get("sensor_status", {}),
            "simulated_sensors": {},
            "is_valid": False,
            "timestamp": None,
        }

    advisor = advisor_engine.evaluate(
        reading,
        weather,
        settings,
        runtime_seconds=device.get("pump_runtime_seconds", 0),
    )
    pending_cmd = get_pending_command(Config.ESP32_DEVICE_ID)

    # Do not expose raw secret API key in plain snapshot; mask if set
    masked_settings = dict(settings)
    if masked_settings.get("weather_api_key"):
        masked_settings["weather_api_key"] = "********"

    return {
        "mode": mode,
        "reading": reading,
        "device": device,
        "weather": weather,
        "advisor": advisor,
        "settings": masked_settings,
        "pending_command": pending_cmd,
        "pump_runtime_seconds": device.get("pump_runtime_seconds", 0),
    }


@api_bp.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "service": "AgroSage AI Backend"})


@api_bp.route("/dashboard", methods=["GET"])
def get_dashboard():
    return jsonify(build_dashboard_snapshot())


@api_bp.route("/stream", methods=["GET"])
def stream_dashboard():
    """Server-Sent Events stream pushing live sensor & pump state updates."""
    def event_stream():
        last_sent = ""
        while True:
            try:
                snapshot = build_dashboard_snapshot()
                encoded = json.dumps(snapshot)
                if encoded != last_sent:
                    yield f"data: {encoded}\n\n"
                    last_sent = encoded
                else:
                    yield ": keepalive\n\n"
            except GeneratorExit:
                break
            except Exception:
                yield ": error\n\n"
            time.sleep(1.5)

    return Response(
        stream_with_context(event_stream()),
        mimetype="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


# ---------------- ESP32 Hardware Endpoints ----------------

@api_bp.route("/sensor-data", methods=["POST"])
def receive_sensor_data():
    payload = request.get_json(silent=True)
    remote_ip = request.headers.get("X-Forwarded-For", request.remote_addr)
    body, code = ingest_esp32_sensor_data(payload, remote_ip=remote_ip)
    return jsonify(body), code


@api_bp.route("/pump-command", methods=["GET"])
def poll_pump_command():
    device_id = request.args.get("device_id", Config.ESP32_DEVICE_ID)
    if device_id != Config.ESP32_DEVICE_ID:
        return jsonify({"error": "Unknown device_id"}), 404
    pending = get_pending_command(device_id)
    return jsonify({"has_command": bool(pending), "command": pending})


@api_bp.route("/pump-ack", methods=["POST"])
def receive_pump_ack():
    payload = request.get_json(silent=True) or {}
    body, code = acknowledge_pump_command(payload)
    return jsonify(body), code


# ---------------- Dashboard Action Endpoints ----------------

@api_bp.route("/pump-control", methods=["POST"])
def control_pump():
    payload = request.get_json(silent=True) or {}
    device_id = payload.get("device_id", Config.ESP32_DEVICE_ID)
    command = payload.get("command")
    emergency = bool(payload.get("emergency", False))
    body, code = request_pump_command(device_id, command, emergency=emergency)
    return jsonify(body), code


@api_bp.route("/pump-control/<command_id>", methods=["GET"])
def pump_command_status(command_id):
    cmd = get_command_status(command_id)
    if not cmd:
        return jsonify({"error": "Command not found"}), 404
    return jsonify(cmd)


@api_bp.route("/readings/latest", methods=["GET"])
def latest_reading():
    mode = request.args.get("mode") or get_all_settings()["mode"]
    return jsonify({"mode": mode, "reading": get_latest_reading(mode)})


@api_bp.route("/readings/history", methods=["GET"])
def readings_history():
    mode = request.args.get("mode") or get_all_settings()["mode"]
    limit = min(200, max(1, int(request.args.get("limit", 40))))
    return jsonify({"mode": mode, "readings": get_reading_history(mode, limit=limit)})


@api_bp.route("/advisor", methods=["GET"])
def get_advisor():
    snap = build_dashboard_snapshot()
    return jsonify(snap["advisor"])


@api_bp.route("/weather", methods=["GET"])
def weather_endpoint():
    settings = get_all_settings()
    return jsonify(get_weather_data(settings))


@api_bp.route("/history", methods=["GET"])
def irrigation_history():
    start_date = request.args.get("start_date", "").strip()
    end_date = request.args.get("end_date", "").strip()
    mode_filter = request.args.get("mode", "").strip().upper()

    clauses = []
    params = []
    if start_date:
        clauses.append("substr(start_time, 1, 10) >= ?")
        params.append(start_date)
    if end_date:
        clauses.append("substr(start_time, 1, 10) <= ?")
        params.append(end_date)
    if mode_filter in ("LIVE", "DEMO"):
        clauses.append("mode = ?")
        params.append(mode_filter)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with db_session() as conn:
        rows = conn.execute(
            f"SELECT * FROM irrigation_sessions {where_sql} ORDER BY id DESC LIMIT 200",
            params,
        ).fetchall()

    return jsonify({"sessions": [dict(r) for r in rows]})


@api_bp.route("/history/export", methods=["GET"])
def export_history_csv():
    start_date = request.args.get("start_date", "").strip()
    end_date = request.args.get("end_date", "").strip()
    mode_filter = request.args.get("mode", "").strip().upper()

    clauses = []
    params = []
    if start_date:
        clauses.append("substr(start_time, 1, 10) >= ?")
        params.append(start_date)
    if end_date:
        clauses.append("substr(start_time, 1, 10) <= ?")
        params.append(end_date)
    if mode_filter in ("LIVE", "DEMO"):
        clauses.append("mode = ?")
        params.append(mode_filter)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with db_session() as conn:
        rows = conn.execute(
            f"SELECT * FROM irrigation_sessions {where_sql} ORDER BY id DESC",
            params,
        ).fetchall()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "ID",
        "Device ID",
        "Mode",
        "Start Time (UTC)",
        "End Time (UTC)",
        "Duration (seconds)",
        "Outcome",
        "Moisture Before (%)",
        "Moisture After (%)",
        "Estimated Water Usage (L)",
        "Flow Sensor Connected",
    ])
    for r in rows:
        writer.writerow([
            r["id"],
            r["device_id"],
            r["mode"],
            r["start_time"],
            r["end_time"] or "",
            r["duration_seconds"],
            r["outcome"],
            r["moisture_before"] if r["moisture_before"] is not None else "",
            r["moisture_after"] if r["moisture_after"] is not None else "",
            r["estimated_water_liters"],
            "Yes" if r["flow_sensor_connected"] else "No (Estimated)",
        ])

    return Response(
        buf.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=agrosage_irrigation_history.csv"},
    )


@api_bp.route("/alerts", methods=["GET"])
def alerts_list():
    unread = request.args.get("unread", "false").lower() == "true"
    return jsonify({"alerts": list_alerts(unread_only=unread)})


@api_bp.route("/alerts/acknowledge", methods=["POST"])
def alerts_ack():
    payload = request.get_json(silent=True) or {}
    acknowledge_alert(alert_id=payload.get("id"), ack_all=bool(payload.get("all", False)))
    return jsonify({"ok": True})


@api_bp.route("/device", methods=["GET"])
def device_status():
    return jsonify(get_device_info())


@api_bp.route("/device/reconnect", methods=["POST"])
def device_reconnect():
    return jsonify({"ok": True, "device": get_device_info()})


@api_bp.route("/settings", methods=["GET", "PUT"])
def settings_endpoint():
    if request.method == "GET":
        s = dict(get_all_settings())
        if s.get("weather_api_key"):
            s["weather_api_key"] = "********"
        return jsonify(s)

    payload = request.get_json(silent=True) or {}
    updates = {}
    if payload.get("irrigation_control_mode") in ("MANUAL", "AUTO"):
        updates["irrigation_control_mode"] = payload["irrigation_control_mode"]
    if "soil_moisture_threshold" in payload:
        updates["soil_moisture_threshold"] = max(5, min(95, float(payload["soil_moisture_threshold"])))
    if "max_pump_runtime_minutes" in payload:
        updates["max_pump_runtime_minutes"] = max(1, min(180, int(payload["max_pump_runtime_minutes"])))
    if "min_tank_level" in payload:
        updates["min_tank_level"] = max(0, min(80, float(payload["min_tank_level"])))
    if "weather_location" in payload:
        updates["weather_location"] = str(payload["weather_location"]).strip() or "Chennai"
    if "weather_api_key" in payload and payload["weather_api_key"] != "********":
        updates["weather_api_key"] = str(payload["weather_api_key"]).strip()

    updated = update_settings_values(updates)
    if updated.get("weather_api_key"):
        updated["weather_api_key"] = "********"
    return jsonify(updated)


@api_bp.route("/mode", methods=["POST"])
def switch_mode():
    payload = request.get_json(silent=True) or {}
    target_mode = str(payload.get("mode", "")).upper().strip()
    if target_mode not in ("LIVE", "DEMO"):
        return jsonify({"error": "mode must be 'LIVE' or 'DEMO'"}), 400

    curr_settings = get_all_settings()
    prev_mode = curr_settings["mode"]
    if prev_mode != target_mode:
        # Cleanly close active simulated/live pump session on mode change so states never bleed
        device = get_device_info()
        if device.get("pump_status"):
            latest = get_latest_reading(prev_mode)
            apply_pump_state_change(
                Config.ESP32_DEVICE_ID,
                prev_mode,
                False,
                outcome="MANUAL_STOP",
                moisture=latest["soil_moisture"] if latest else None,
            )
        update_settings_values({"mode": target_mode})

    return jsonify({"ok": True, "mode": target_mode})
