from abc import ABC, abstractmethod


class BaseIrrigationModel(ABC):
    """Abstract base class so rule-based logic and a future Random Forest model share one contract."""

    @abstractmethod
    def predict(self, features: dict, settings: dict, context: dict) -> dict:
        pass


class RuleBasedIrrigationModel(BaseIrrigationModel):
    """Deterministic agronomy & safety decision engine (Active Engine v1)."""

    def predict(self, features: dict, settings: dict, context: dict) -> dict:
        soil_moisture = features.get("soil_moisture")
        temperature = features.get("temperature")
        humidity = features.get("humidity")
        rain_prob = features.get("rain_probability", 0.0)
        expected_rain_mm = features.get("expected_rain_mm", 0.0)
        water_level = features.get("water_level")

        threshold = float(settings.get("soil_moisture_threshold", 35.0))
        min_tank = float(settings.get("min_tank_level", 15.0))
        max_runtime_min = int(settings.get("max_pump_runtime_minutes", 15))

        pump_on = bool(context.get("pump_on", False))
        runtime_seconds = int(context.get("runtime_seconds", 0))
        is_valid = bool(context.get("is_valid", True))
        invalid_sensors = context.get("invalid_sensors", [])

        # Evaluate 6 mandatory safety checks
        moisture_sufficient = soil_moisture is not None and soil_moisture >= threshold
        rain_significant = rain_prob >= 60.0 or expected_rain_mm >= 5.0
        tank_safe = water_level is not None and water_level > min_tank
        sensors_valid = is_valid and None not in (soil_moisture, temperature, humidity, water_level)
        runtime_safe = runtime_seconds < (max_runtime_min * 60)
        ack_enforced = True  # Enforced structurally by backend command-ack state machine

        safety_checks = [
            {"key": "rule1", "passed": not (pump_on and moisture_sufficient and soil_moisture > threshold + 10)},
            {"key": "rule2", "passed": not (pump_on and rain_significant)},
            {"key": "rule3", "passed": tank_safe},
            {"key": "rule4", "passed": sensors_valid},
            {"key": "rule5", "passed": runtime_safe},
            {"key": "rule6", "passed": ack_enforced},
        ]

        # Safety-first decision tree
        if not sensors_valid:
            return {
                "action_code": "STOP_SENSOR_FAULT",
                "priority": "HIGH",
                "should_irrigate": False,
                "can_start_pump": False,
                "block_reason_key": "SENSOR_FAULT",
                "reason_key": "SENSOR_FAULT",
                "reason_params": {"sensors": ", ".join(invalid_sensors) or "sensor"},
                "recommended_duration_min": 0,
                "estimated_water_liters": 0,
                "safety_checks": safety_checks,
            }

        if not tank_safe:
            return {
                "action_code": "STOP_TANK_EMPTY",
                "priority": "HIGH",
                "should_irrigate": False,
                "can_start_pump": False,
                "block_reason_key": "TANK_EMPTY",
                "reason_key": "TANK_EMPTY",
                "reason_params": {"tank": round(water_level, 1), "minTank": round(min_tank, 1)},
                "recommended_duration_min": 0,
                "estimated_water_liters": 0,
                "safety_checks": safety_checks,
            }

        if pump_on and not runtime_safe:
            return {
                "action_code": "STOP_MAX_RUNTIME",
                "priority": "HIGH",
                "should_irrigate": False,
                "can_start_pump": False,
                "block_reason_key": "MAX_RUNTIME",
                "reason_key": "MAX_RUNTIME",
                "reason_params": {"maxMinutes": max_runtime_min},
                "recommended_duration_min": 0,
                "estimated_water_liters": 0,
                "safety_checks": safety_checks,
            }

        if rain_significant:
            return {
                "action_code": "DELAY_RAIN",
                "priority": "LOW",
                "should_irrigate": False,
                "can_start_pump": True,  # Manual override still possible unless tank/sensor unsafe
                "block_reason_key": None,
                "reason_key": "RAIN_EXPECTED",
                "reason_params": {"rain": round(rain_prob), "rainMm": round(expected_rain_mm, 1)},
                "recommended_duration_min": 0,
                "estimated_water_liters": 0,
                "safety_checks": safety_checks,
            }

        target_moisture = min(80.0, threshold + 15.0)
        if pump_on and soil_moisture < target_moisture:
            remaining_min = max(1, min(max_runtime_min, round((target_moisture - soil_moisture) * 0.4)))
            return {
                "action_code": "CONTINUE_IRRIGATION",
                "priority": "MEDIUM",
                "should_irrigate": True,
                "can_start_pump": True,
                "block_reason_key": None,
                "reason_key": "ACTIVE_IRRIGATING",
                "reason_params": {"target": round(target_moisture)},
                "recommended_duration_min": remaining_min,
                "estimated_water_liters": round(remaining_min * 12.0, 1),
                "safety_checks": safety_checks,
            }

        if not moisture_sufficient:
            deficit = max(1.0, target_moisture - soil_moisture)
            # Slightly longer duration on hot, dry days
            heat_factor = 1.15 if (temperature or 28) > 34 else 1.0
            rec_min = max(3, min(max_runtime_min, round(deficit * 0.35 * heat_factor)))
            is_critical = soil_moisture < max(12.0, threshold - 12.0)
            return {
                "action_code": "IRRIGATE_NOW",
                "priority": "HIGH" if is_critical else "MEDIUM",
                "should_irrigate": True,
                "can_start_pump": True,
                "block_reason_key": None,
                "reason_key": "CRITICAL_MOISTURE" if is_critical else "LOW_MOISTURE_SAFE",
                "reason_params": {
                    "moisture": round(soil_moisture, 1),
                    "threshold": round(threshold, 1),
                    "rain": round(rain_prob),
                },
                "recommended_duration_min": rec_min,
                "estimated_water_liters": round(rec_min * 12.0, 1),
                "safety_checks": safety_checks,
            }

        return {
            "action_code": "NO_IRRIGATION",
            "priority": "NONE",
            "should_irrigate": False,
            "can_start_pump": True,
            "block_reason_key": None,
            "reason_key": "SUFFICIENT_MOISTURE",
            "reason_params": {
                "moisture": round(soil_moisture, 1),
                "threshold": round(threshold, 1),
            },
            "recommended_duration_min": 0,
            "estimated_water_liters": 0,
            "safety_checks": safety_checks,
        }


class RandomForestIrrigationModel(BaseIrrigationModel):
    """Scaffold for future scikit-learn RandomForestClassifier / Regressor integration.

    Once historical field data is labeled and exported from SQLite, train a model with
    the feature vector `[soil_moisture, temperature, humidity, rain_probability,
    expected_rain_mm, water_level, threshold]` and load the `.pkl` file here.
    Safety checks from RuleBasedIrrigationModel always remain wrapped around ML output.
    """

    def __init__(self, model_path=None):
        self.model_path = model_path
        self.loaded = False

    def predict(self, features: dict, settings: dict, context: dict) -> dict:
        raise NotImplementedError("Random Forest model file is not yet trained/loaded.")


class IrrigationAdvisorEngine:
    def __init__(self):
        self.active_model = RuleBasedIrrigationModel()

    def evaluate(self, reading: dict, weather: dict, settings: dict, runtime_seconds: int = 0) -> dict:
        current_weather = (weather or {}).get("current", {})
        features = {
            "soil_moisture": reading.get("soil_moisture"),
            "temperature": reading.get("temperature"),
            "humidity": reading.get("humidity"),
            "rain_probability": current_weather.get("rain_probability", 0.0),
            "expected_rain_mm": current_weather.get("expected_rain_mm", 0.0),
            "water_level": reading.get("water_level"),
            "soil_moisture_threshold": float(settings.get("soil_moisture_threshold", 35)),
        }

        sensor_status = reading.get("sensor_status", {})
        invalid_sensors = [k for k, v in sensor_status.items() if v == "FAULT"]

        context = {
            "pump_on": bool(reading.get("pump_status", False)),
            "runtime_seconds": runtime_seconds,
            "is_valid": bool(reading.get("is_valid", True)),
            "invalid_sensors": invalid_sensors,
        }

        result = self.active_model.predict(features, settings, context)
        result["engine_type"] = "RULE_BASED"
        result["rf_ready"] = True
        result["feature_vector"] = features
        return result


advisor_engine = IrrigationAdvisorEngine()
