import json
from datetime import datetime, timezone, timedelta
from database import db_session, utc_now_iso


def create_alert(alert_type: str, severity: str, mode: str, params: dict, message: str, cooldown_seconds: int = 90):
    """Insert an alert unless the same alert_type was recently created within cooldown."""
    cutoff = (datetime.now(timezone.utc) - timedelta(seconds=cooldown_seconds)).isoformat()
    with db_session() as conn:
        existing = conn.execute(
            """
            SELECT id FROM alerts
            WHERE alert_type = ? AND mode = ? AND created_at > ?
            ORDER BY id DESC LIMIT 1
            """,
            (alert_type, mode, cutoff),
        ).fetchone()
        if existing:
            return None

        cur = conn.execute(
            """
            INSERT INTO alerts (alert_type, severity, mode, params_json, message, acknowledged, created_at)
            VALUES (?, ?, ?, ?, ?, 0, ?)
            """,
            (alert_type, severity, mode, json.dumps(params or {}), message, utc_now_iso()),
        )
        return cur.lastrowid


def evaluate_sensor_alerts(reading: dict, weather: dict, settings: dict, mode: str):
    if not reading:
        return

    threshold = float(settings.get("soil_moisture_threshold", 35))
    min_tank = float(settings.get("min_tank_level", 15))

    sensor_status = reading.get("sensor_status", {})
    faults = [k for k, v in sensor_status.items() if v == "FAULT"]
    if faults or not reading.get("is_valid", True):
        create_alert(
            "SENSOR_FAILURE",
            "critical",
            mode,
            {"sensors": ", ".join(faults) or "sensor"},
            f"Sensor failure detected on: {', '.join(faults) or 'unknown'}",
            cooldown_seconds=60,
        )

    soil = reading.get("soil_moisture")
    if soil is not None and soil < threshold:
        create_alert(
            "LOW_SOIL_MOISTURE",
            "warning",
            mode,
            {"value": round(soil, 1), "threshold": round(threshold, 1)},
            f"Soil moisture dropped to {round(soil, 1)}% (threshold {round(threshold, 1)}%)",
            cooldown_seconds=120,
        )

    tank = reading.get("water_level")
    if tank is not None and tank <= min_tank:
        create_alert(
            "LOW_WATER_TANK",
            "critical",
            mode,
            {"value": round(tank, 1), "threshold": round(min_tank, 1)},
            f"Water tank level critical at {round(tank, 1)}%",
            cooldown_seconds=90,
        )

    batt = reading.get("battery_level")
    batt_v = reading.get("battery_voltage")
    if batt is not None and batt <= 20:
        create_alert(
            "LOW_BATTERY",
            "warning",
            mode,
            {"value": round(batt, 1), "voltage": round(batt_v or 11.0, 2)},
            f"Battery low at {round(batt, 1)}%",
            cooldown_seconds=180,
        )

    rain_prob = (weather or {}).get("current", {}).get("rain_probability", 0)
    if rain_prob >= 65:
        create_alert(
            "HEAVY_RAINFALL",
            "info",
            mode,
            {"value": round(rain_prob)},
            f"Heavy rainfall expected ({round(rain_prob)}%)",
            cooldown_seconds=300,
        )


def list_alerts(unread_only: bool = False, limit: int = 50):
    with db_session() as conn:
        if unread_only:
            rows = conn.execute(
                "SELECT * FROM alerts WHERE acknowledged = 0 ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM alerts ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()

    result = []
    for r in rows:
        result.append(
            {
                "id": r["id"],
                "alert_type": r["alert_type"],
                "severity": r["severity"],
                "mode": r["mode"],
                "params": json.loads(r["params_json"] or "{}"),
                "message": r["message"],
                "acknowledged": bool(r["acknowledged"]),
                "created_at": r["created_at"],
            }
        )
    return result


def acknowledge_alert(alert_id: int = None, ack_all: bool = False):
    with db_session() as conn:
        if ack_all:
            conn.execute("UPDATE alerts SET acknowledged = 1 WHERE acknowledged = 0")
        elif alert_id is not None:
            conn.execute("UPDATE alerts SET acknowledged = 1 WHERE id = ?", (alert_id,))
