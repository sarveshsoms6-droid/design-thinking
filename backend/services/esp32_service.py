import json
import threading
import uuid
from datetime import datetime, timezone
from config import Config
from database import db_session, get_all_settings, utc_now_iso
from models import validate_esp32_payload
from ai.irrigation_advisor import advisor_engine
from services.weather_service import get_weather_data
from services.alert_service import create_alert, evaluate_sensor_alerts

_LOCK = threading.Lock()


def compute_connection_status(last_heartbeat_iso: str) -> str:
    if not last_heartbeat_iso:
        return "disconnected"
    try:
        hb = datetime.fromisoformat(last_heartbeat_iso)
        if hb.tzinfo is None:
            hb = hb.replace(tzinfo=timezone.utc)
        elapsed = (datetime.now(timezone.utc) - hb).total_seconds()
        if elapsed <= Config.RECONNECTING_AFTER_SECONDS:
            return "connected"
        if elapsed <= Config.DISCONNECTED_AFTER_SECONDS:
            return "reconnecting"
        return "disconnected"
    except Exception:
        return "disconnected"


def get_device_info() -> dict:
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM devices WHERE device_id = ?",
            (Config.ESP32_DEVICE_ID,),
        ).fetchone()

    if not row:
        return {
            "device_id": Config.ESP32_DEVICE_ID,
            "device_name": Config.ESP32_DEVICE_NAME,
            "connection_status": "disconnected",
            "sensor_status": {},
            "pump_status": False,
        }

    conn_status = compute_connection_status(row["last_heartbeat"])
    runtime_sec = 0
    if row["pump_status"] and row["pump_started_at"]:
        try:
            started = datetime.fromisoformat(row["pump_started_at"])
            if started.tzinfo is None:
                started = started.replace(tzinfo=timezone.utc)
            runtime_sec = max(0, int((datetime.now(timezone.utc) - started).total_seconds()))
        except Exception:
            runtime_sec = 0

    return {
        "device_id": row["device_id"],
        "device_name": row["device_name"],
        "ip_address": row["ip_address"],
        "wifi_rssi": row["wifi_rssi"],
        "firmware_version": row["firmware_version"],
        "last_heartbeat": row["last_heartbeat"],
        "connection_status": conn_status,
        "sensor_status": json.loads(row["sensor_status_json"] or "{}"),
        "pump_status": bool(row["pump_status"]),
        "pump_started_at": row["pump_started_at"],
        "pump_runtime_seconds": runtime_sec,
        "updated_at": row["updated_at"],
    }


def _row_to_reading(row) -> dict:
    if not row:
        return None
    return {
        "id": row["id"],
        "device_id": row["device_id"],
        "mode": row["mode"],
        "soil_moisture": row["soil_moisture"],
        "temperature": row["temperature"],
        "humidity": row["humidity"],
        "water_level": row["water_level"],
        "battery_voltage": row["battery_voltage"],
        "battery_current": row["battery_current"],
        "battery_level": row["battery_level"],
        "npk_n": row["npk_n"],
        "npk_p": row["npk_p"],
        "npk_k": row["npk_k"],
        "pump_status": bool(row["pump_status"]),
        "sensor_status": json.loads(row["sensor_status_json"] or "{}"),
        "simulated_sensors": json.loads(row["simulated_sensors_json"] or "{}"),
        "is_valid": bool(row["is_valid"]),
        "timestamp": row["timestamp"],
    }


def get_latest_reading(mode: str) -> dict:
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM sensor_readings WHERE mode = ? ORDER BY id DESC LIMIT 1",
            (mode,),
        ).fetchone()
    return _row_to_reading(row)


def get_reading_history(mode: str, limit: int = 40) -> list:
    with db_session() as conn:
        rows = conn.execute(
            "SELECT * FROM sensor_readings WHERE mode = ? ORDER BY id DESC LIMIT ?",
            (mode, limit),
        ).fetchall()
    return [_row_to_reading(r) for r in reversed(rows)]


def get_pending_command(device_id: str = None) -> dict:
    target_id = device_id or Config.ESP32_DEVICE_ID
    with db_session() as conn:
        row = conn.execute(
            """
            SELECT * FROM pump_commands
            WHERE device_id = ? AND status = 'PENDING'
            ORDER BY requested_at DESC LIMIT 1
            """,
            (target_id,),
        ).fetchone()

    if not row:
        return None

    return {
        "command_id": row["command_id"],
        "device_id": row["device_id"],
        "command": row["command"],
        "mode": row["mode"],
        "status": row["status"],
        "emergency": bool(row["emergency"]),
        "requested_at": row["requested_at"],
    }


def get_command_status(command_id: str) -> dict:
    with db_session() as conn:
        row = conn.execute(
            "SELECT * FROM pump_commands WHERE command_id = ?",
            (command_id,),
        ).fetchone()
    if not row:
        return None
    return {
        "command_id": row["command_id"],
        "device_id": row["device_id"],
        "command": row["command"],
        "mode": row["mode"],
        "status": row["status"],
        "emergency": bool(row["emergency"]),
        "requested_at": row["requested_at"],
        "acked_at": row["acked_at"],
        "error": row["error_message"],
    }


def _close_open_irrigation_session(conn, device_id: str, mode: str, outcome: str, moisture_after: float):
    open_sess = conn.execute(
        """
        SELECT * FROM irrigation_sessions
        WHERE device_id = ? AND mode = ? AND end_time IS NULL
        ORDER BY id DESC LIMIT 1
        """,
        (device_id, mode),
    ).fetchone()
    if not open_sess:
        return

    now_dt = datetime.now(timezone.utc)
    try:
        start_dt = datetime.fromisoformat(open_sess["start_time"])
        if start_dt.tzinfo is None:
            start_dt = start_dt.replace(tzinfo=timezone.utc)
        dur = max(1, int((now_dt - start_dt).total_seconds()))
    except Exception:
        dur = 0

    est_liters = round((dur / 60.0) * Config.ESTIMATED_PUMP_FLOW_LPM, 2)
    conn.execute(
        """
        UPDATE irrigation_sessions
        SET end_time = ?, duration_seconds = ?, outcome = ?,
            moisture_after = ?, estimated_water_liters = ?
        WHERE id = ?
        """,
        (now_dt.isoformat(), dur, outcome, moisture_after, est_liters, open_sess["id"]),
    )


def apply_pump_state_change(device_id: str, mode: str, next_pump_on: bool, outcome: str = "MANUAL_STOP", moisture: float = None):
    now_iso = utc_now_iso()
    with db_session() as conn:
        dev = conn.execute("SELECT pump_status FROM devices WHERE device_id = ?", (device_id,)).fetchone()
        prev_on = bool(dev["pump_status"]) if dev else False

        conn.execute(
            """
            UPDATE devices
            SET pump_status = ?,
                pump_started_at = CASE
                    WHEN ? = 1 AND pump_status = 0 THEN ?
                    WHEN ? = 0 THEN NULL
                    ELSE pump_started_at
                END,
                updated_at = ?
            WHERE device_id = ?
            """,
            (1 if next_pump_on else 0, 1 if next_pump_on else 0, now_iso, 1 if next_pump_on else 0, now_iso, device_id),
        )

        if next_pump_on and not prev_on:
            conn.execute(
                """
                INSERT INTO irrigation_sessions (
                    device_id, mode, start_time, end_time, duration_seconds,
                    outcome, moisture_before, moisture_after, estimated_water_liters, flow_sensor_connected
                ) VALUES (?, ?, ?, NULL, 0, 'RUNNING', ?, NULL, 0, 0)
                """,
                (device_id, mode, now_iso, moisture),
            )
        elif not next_pump_on and prev_on:
            _close_open_irrigation_session(conn, device_id, mode, outcome, moisture)


def acknowledge_pump_command(payload: dict) -> tuple[dict, int]:
    command_id = str(payload.get("command_id", "")).strip()
    device_id = str(payload.get("device_id", Config.ESP32_DEVICE_ID)).strip()
    applied = bool(payload.get("applied", True))
    reported_pump_status = payload.get("pump_status")
    err_msg = payload.get("message")

    with _LOCK:
        with db_session() as conn:
            cmd_row = conn.execute(
                "SELECT * FROM pump_commands WHERE command_id = ?",
                (command_id,),
            ).fetchone()
            if not cmd_row:
                return {"error": "Unknown command_id"}, 404
            if cmd_row["device_id"] != device_id:
                return {"error": "Device ID mismatch"}, 400
            if cmd_row["status"] in ("TIMEOUT", "FAILED"):
                return {"error": "Command already expired"}, 409

            now_iso = utc_now_iso()
            if not applied:
                conn.execute(
                    """
                    UPDATE pump_commands
                    SET status = 'FAILED', acked_at = ?, error_message = ?
                    WHERE command_id = ?
                    """,
                    (now_iso, err_msg or "ESP32 rejected pump command", command_id),
                )
                return {"ok": False, "status": "FAILED", "error": err_msg}, 200

            conn.execute(
                """
                UPDATE pump_commands
                SET status = 'ACKNOWLEDGED', acked_at = ?, error_message = NULL
                WHERE command_id = ?
                """,
                (now_iso, command_id),
            )

        target_on = cmd_row["command"] == "ON"
        if reported_pump_status is not None:
            target_on = bool(reported_pump_status)

        latest = get_latest_reading(cmd_row["mode"])
        curr_moisture = latest["soil_moisture"] if latest else None

        outcome = "EMERGENCY_STOP" if cmd_row["emergency"] else ("MANUAL_STOP" if not target_on else "RUNNING")
        apply_pump_state_change(device_id, cmd_row["mode"], target_on, outcome=outcome, moisture=curr_moisture)

        # Also log an updated reading snapshot when acked in DEMO/LIVE so UI updates immediately
        if latest:
            with db_session() as conn:
                conn.execute(
                    """
                    INSERT INTO sensor_readings (
                        device_id, mode, soil_moisture, temperature, humidity, water_level,
                        battery_voltage, battery_current, battery_level, npk_n, npk_p, npk_k,
                        pump_status, sensor_status_json, simulated_sensors_json, is_valid, timestamp
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        device_id,
                        cmd_row["mode"],
                        latest["soil_moisture"],
                        latest["temperature"],
                        latest["humidity"],
                        latest["water_level"],
                        latest["battery_voltage"],
                        latest["battery_current"],
                        latest["battery_level"],
                        latest["npk_n"],
                        latest["npk_p"],
                        latest["npk_k"],
                        1 if target_on else 0,
                        json.dumps(latest["sensor_status"]),
                        json.dumps(latest["simulated_sensors"]),
                        1 if latest["is_valid"] else 0,
                        utc_now_iso(),
                    ),
                )

    return {
        "ok": True,
        "command_id": command_id,
        "status": "ACKNOWLEDGED",
        "pump_status": target_on,
    }, 200


def request_pump_command(device_id: str, command: str, emergency: bool = False) -> tuple[dict, int]:
    cmd = str(command or "").upper().strip()
    if cmd not in ("ON", "OFF"):
        return {"error": "command must be 'ON' or 'OFF'"}, 400
    if device_id != Config.ESP32_DEVICE_ID:
        return {"error": f"Unknown device_id. Expected {Config.ESP32_DEVICE_ID}"}, 404

    settings = get_all_settings()
    mode = settings["mode"]
    device = get_device_info()
    latest = get_latest_reading(mode)
    weather = get_weather_data(settings)

    # Safety checks on START (OFF / Emergency Stop is NEVER blocked!)
    if cmd == "ON" and not emergency:
        if mode == "LIVE" and device["connection_status"] == "disconnected":
            return {"error": "ESP32 is disconnected. Cannot start pump safely in LIVE mode."}, 400

        if latest:
            advice = advisor_engine.evaluate(
                latest, weather, settings, runtime_seconds=device.get("pump_runtime_seconds", 0)
            )
            if not advice.get("can_start_pump", True):
                return {
                    "error": f"Blocked by safety check: {advice.get('action_code')}",
                    "reason_key": advice.get("block_reason_key"),
                }, 400

    with _LOCK:
        # Cancel stale pending commands for clarity
        with db_session() as conn:
            conn.execute(
                """
                UPDATE pump_commands
                SET status = 'FAILED', error_message = 'Superseded by newer command'
                WHERE device_id = ? AND status = 'PENDING'
                """,
                (device_id,),
            )

            command_id = f"cmd_{uuid.uuid4().hex[:12]}"
            conn.execute(
                """
                INSERT INTO pump_commands (
                    command_id, device_id, command, mode, status, emergency, requested_at
                ) VALUES (?, ?, ?, ?, 'PENDING', ?, ?)
                """,
                (command_id, device_id, cmd, mode, 1 if emergency else 0, utc_now_iso()),
            )

    # In DEMO mode, simulate realistic hardware relay acknowledgement delay (0.7s)
    if mode == "DEMO":
        def _sim_ack():
            acknowledge_pump_command(
                {
                    "command_id": command_id,
                    "device_id": device_id,
                    "applied": True,
                    "pump_status": cmd == "ON",
                    "message": "Simulated relay acknowledgement",
                }
            )

        timer = threading.Timer(0.7, _sim_ack)
        timer.daemon = True
        timer.start()

    return {
        "ok": True,
        "command_id": command_id,
        "device_id": device_id,
        "command": cmd,
        "mode": mode,
        "status": "PENDING",
        "message": "Command queued. Waiting for ESP32 confirmation.",
    }, 202


def ingest_esp32_sensor_data(payload: dict, remote_ip: str = None) -> tuple[dict, int]:
    cleaned, invalid_sensors, errors = validate_esp32_payload(payload)
    if cleaned is None:
        return {"ok": False, "errors": errors}, 400

    device_id = cleaned["device_id"] or Config.ESP32_DEVICE_ID
    if device_id != Config.ESP32_DEVICE_ID:
        return {"ok": False, "error": f"Unregistered device_id '{device_id}'"}, 404

    now_iso = utc_now_iso()
    ip_addr = str(payload.get("ip_address") or remote_ip or "").strip() or None
    rssi = payload.get("rssi")
    firmware = str(payload.get("firmware_version") or "v1.0.0-esp32")

    with _LOCK:
        # Respect backend confirmed pump state unless there's no pending command
        pending = get_pending_command(device_id)
        with db_session() as conn:
            dev_row = conn.execute("SELECT pump_status FROM devices WHERE device_id = ?", (device_id,)).fetchone()
            confirmed_pump_on = bool(dev_row["pump_status"]) if dev_row else False

            # Update device heartbeat & metadata
            conn.execute(
                """
                UPDATE devices
                SET ip_address = COALESCE(?, ip_address),
                    wifi_rssi = COALESCE(?, wifi_rssi),
                    firmware_version = ?,
                    last_heartbeat = ?,
                    sensor_status_json = ?,
                    updated_at = ?
                WHERE device_id = ?
                """,
                (
                    ip_addr,
                    rssi,
                    firmware,
                    now_iso,
                    json.dumps(cleaned["sensor_status"]),
                    now_iso,
                    device_id,
                ),
            )

            # Store reading under LIVE mode (never mixed with DEMO)
            conn.execute(
                """
                INSERT INTO sensor_readings (
                    device_id, mode, soil_moisture, temperature, humidity, water_level,
                    battery_voltage, battery_current, battery_level, npk_n, npk_p, npk_k,
                    pump_status, sensor_status_json, simulated_sensors_json, is_valid, timestamp
                ) VALUES (?, 'LIVE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    device_id,
                    cleaned["soil_moisture"],
                    cleaned["temperature"],
                    cleaned["humidity"],
                    cleaned["water_level"],
                    cleaned["battery_voltage"],
                    cleaned["battery_current"],
                    cleaned["battery_level"],
                    cleaned["npk_n"],
                    cleaned["npk_p"],
                    cleaned["npk_k"],
                    1 if confirmed_pump_on else 0,
                    json.dumps(cleaned["sensor_status"]),
                    json.dumps(cleaned["simulated_sensors"]),
                    1 if cleaned["is_valid"] else 0,
                    now_iso,
                ),
            )

    settings = get_all_settings()
    weather = get_weather_data(settings)
    cleaned["pump_status"] = confirmed_pump_on
    evaluate_sensor_alerts(cleaned, weather, settings, mode="LIVE")

    # Safety interlock during active pumping in LIVE mode
    if confirmed_pump_on and not pending:
        min_tank = float(settings.get("min_tank_level", 15))
        if not cleaned["is_valid"] or (cleaned["water_level"] is not None and cleaned["water_level"] <= min_tank):
            request_pump_command(device_id, "OFF", emergency=True)
            pending = get_pending_command(device_id)
    elif settings.get("irrigation_control_mode") == "AUTO" and not pending and cleaned["is_valid"]:
        advice = advisor_engine.evaluate(
            cleaned, weather, settings, runtime_seconds=get_device_info().get("pump_runtime_seconds", 0)
        )
        if not confirmed_pump_on and advice["should_irrigate"] and advice["can_start_pump"]:
            request_pump_command(device_id, "ON")
            pending = get_pending_command(device_id)
        elif confirmed_pump_on and not advice["should_irrigate"]:
            request_pump_command(device_id, "OFF")
            pending = get_pending_command(device_id)

    return {
        "ok": True,
        "device_id": device_id,
        "is_valid": cleaned["is_valid"],
        "invalid_sensors": invalid_sensors,
        "pending_command": pending,
        "timestamp": now_iso,
    }, 200


def check_timeouts_and_safety():
    """Background watchdog: marks timed-out ESP32 commands, checks disconnection & max pump runtime."""
    settings = get_all_settings()
    mode = settings["mode"]
    now_dt = datetime.now(timezone.utc)

    # 1. Timeout unacknowledged commands
    timed_out_alerts = []
    with db_session() as conn:
        pending_rows = conn.execute(
            "SELECT * FROM pump_commands WHERE status = 'PENDING'"
        ).fetchall()

        for row in pending_rows:
            try:
                req_dt = datetime.fromisoformat(row["requested_at"])
                if req_dt.tzinfo is None:
                    req_dt = req_dt.replace(tzinfo=timezone.utc)
                if (now_dt - req_dt).total_seconds() >= Config.PUMP_ACK_TIMEOUT_SECONDS:
                    conn.execute(
                        """
                        UPDATE pump_commands
                        SET status = 'TIMEOUT', error_message = ?
                        WHERE command_id = ?
                        """,
                        (
                            f"ESP32 did not acknowledge {row['command']} within {Config.PUMP_ACK_TIMEOUT_SECONDS}s",
                            row["command_id"],
                        ),
                    )
                    timed_out_alerts.append((row["mode"], row["command"]))
            except Exception:
                pass

    for alert_mode, cmd_name in timed_out_alerts:
        create_alert(
            "PUMP_ACK_TIMEOUT",
            "critical",
            alert_mode,
            {"command": cmd_name},
            f"Pump {cmd_name} acknowledgement timed out",
            cooldown_seconds=10,
        )

    # 2. Check ESP32 disconnection in LIVE mode
    device = get_device_info()
    if mode == "LIVE" and device["last_heartbeat"] and device["connection_status"] == "disconnected":
        create_alert(
            "ESP32_DISCONNECTED",
            "critical",
            "LIVE",
            {"deviceId": device["device_id"], "seconds": Config.DISCONNECTED_AFTER_SECONDS},
            f"ESP32 {device['device_id']} disconnected",
            cooldown_seconds=120,
        )

    # 3. Enforce max pump runtime safety cutoff
    max_sec = int(settings.get("max_pump_runtime_minutes", 15)) * 60
    if device["pump_status"] and device["pump_runtime_seconds"] >= max_sec:
        if not get_pending_command(device["device_id"]):
            create_alert(
                "PUMP_MAX_RUNTIME",
                "warning",
                mode,
                {"minutes": settings.get("max_pump_runtime_minutes", 15)},
                "Maximum pump running time reached — stopping pump automatically",
                cooldown_seconds=60,
            )
            request_pump_command(device["device_id"], "OFF", emergency=True)
