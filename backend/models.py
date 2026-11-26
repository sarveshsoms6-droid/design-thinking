import math


def _parse_float(value):
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
        if math.isnan(num) or math.isinf(num):
            return None
        return num
    except (TypeError, ValueError):
        return None


def compute_battery_percentage(voltage):
    """Estimate 12V battery charge percentage from resting voltage (10.5V - 12.6V)."""
    if voltage is None:
        return None
    pct = ((voltage - 10.5) / (12.6 - 10.5)) * 100.0
    return round(max(0.0, min(100.0, pct)), 1)


def validate_esp32_payload(payload):
    """Validate and normalize incoming JSON sensor data from ESP32.

    Returns (cleaned_reading, invalid_sensors, errors).
    Invalid primary sensors become None and trigger safety alerts instead of
    fabricating readings.
    """
    if not isinstance(payload, dict):
        return None, ["payload"], ["JSON object expected"]

    errors = []
    invalid_sensors = []

    raw_sim = payload.get("simulated_sensors")
    if not isinstance(raw_sim, dict):
        raw_sim = {}

    soil = _parse_float(payload.get("soil_moisture"))
    if soil is None or soil < 0 or soil > 100:
        soil = None
        invalid_sensors.append("soil_moisture")
        errors.append("soil_moisture out of range [0, 100] or missing")

    temp = _parse_float(payload.get("temperature"))
    if temp is None or temp < -10 or temp > 80:
        temp = None
        invalid_sensors.append("temperature")
        errors.append("temperature out of range [-10, 80] or missing")

    humidity = _parse_float(payload.get("humidity"))
    if humidity is None or humidity < 0 or humidity > 100:
        humidity = None
        invalid_sensors.append("humidity")
        errors.append("humidity out of range [0, 100] or missing")

    water_level = _parse_float(payload.get("water_level"))
    if water_level is None or water_level < 0 or water_level > 100:
        water_level = None
        invalid_sensors.append("water_level")
        errors.append("water_level out of range [0, 100] or missing")

    # Optional future modules (clearly marked simulated if not physically attached)
    batt_v = _parse_float(payload.get("battery_voltage"))
    batt_c = _parse_float(payload.get("battery_current"))
    battery_is_simulated = raw_sim.get("battery", True)
    if batt_v is None or batt_v < 0 or batt_v > 30:
        batt_v = 12.1
        batt_c = 1.4 if payload.get("pump_status") else 0.35
        battery_is_simulated = True
    if batt_c is None or batt_c < 0 or batt_c > 25:
        batt_c = 1.4 if payload.get("pump_status") else 0.35

    npk_n = _parse_float(payload.get("npk_n"))
    npk_p = _parse_float(payload.get("npk_p"))
    npk_k = _parse_float(payload.get("npk_k"))
    npk_is_simulated = raw_sim.get("npk", True)
    if npk_n is None or npk_p is None or npk_k is None:
        npk_n = npk_n if npk_n is not None else 45.0
        npk_p = npk_p if npk_p is not None else 30.0
        npk_k = npk_k if npk_k is not None else 25.0
        npk_is_simulated = True

    flow_is_simulated = raw_sim.get("flow", True)
    pump_status = bool(payload.get("pump_status", False))

    sensor_status = {
        "soil_moisture": "FAULT" if "soil_moisture" in invalid_sensors else "OK",
        "dht22": "FAULT"
        if ("temperature" in invalid_sensors or "humidity" in invalid_sensors)
        else "OK",
        "water_level": "FAULT" if "water_level" in invalid_sensors else "OK",
        "relay": "OK",
        "npk": "SIMULATED" if npk_is_simulated else "OK",
        "battery": "SIMULATED" if battery_is_simulated else "OK",
        "flow": "ESTIMATED" if flow_is_simulated else "OK",
    }

    simulated_sensors = {
        "soil_moisture": bool(raw_sim.get("soil_moisture", False)),
        "temperature": bool(raw_sim.get("temperature", False)),
        "humidity": bool(raw_sim.get("humidity", False)),
        "water_level": bool(raw_sim.get("water_level", False)),
        "battery": bool(battery_is_simulated),
        "npk": bool(npk_is_simulated),
        "flow": bool(flow_is_simulated),
    }

    cleaned = {
        "device_id": str(payload.get("device_id", "")).strip(),
        "soil_moisture": round(soil, 2) if soil is not None else None,
        "temperature": round(temp, 2) if temp is not None else None,
        "humidity": round(humidity, 2) if humidity is not None else None,
        "water_level": round(water_level, 2) if water_level is not None else None,
        "battery_voltage": round(batt_v, 2),
        "battery_current": round(batt_c, 2),
        "battery_level": compute_battery_percentage(batt_v),
        "npk_n": round(npk_n, 1),
        "npk_p": round(npk_p, 1),
        "npk_k": round(npk_k, 1),
        "pump_status": pump_status,
        "sensor_status": sensor_status,
        "simulated_sensors": simulated_sensors,
        "is_valid": len(invalid_sensors) == 0,
    }

    return cleaned, invalid_sensors, errors
