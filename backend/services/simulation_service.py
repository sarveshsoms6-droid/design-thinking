import json
import math
import random
import time
from config import Config
from database import db_session, get_all_settings, utc_now_iso
from models import compute_battery_percentage
from ai.irrigation_advisor import advisor_engine
from services.weather_service import get_weather_data
from services.alert_service import evaluate_sensor_alerts
from services.esp32_service import (
    get_device_info,
    get_latest_reading,
    get_pending_command,
    request_pump_command,
    apply_pump_state_change,
)


class DemoSimulator:
    def __init__(self):
        self.soil_moisture = 38.0
        self.temperature = 29.4
        self.humidity = 67.0
        self.water_level = 76.0
        self.battery_voltage = 12.15
        self.npk_n = 44.0
        self.npk_p = 29.0
        self.npk_k = 34.0
        self._tick_count = 0

    def seed_if_empty(self):
        """Ensure DEMO mode has realistic initial history points immediately on boot."""
        with db_session() as conn:
            cnt = conn.execute(
                "SELECT COUNT(*) AS c FROM sensor_readings WHERE mode = 'DEMO'"
            ).fetchone()["c"]
        if cnt == 0:
            for _ in range(12):
                self.step(force_demo=True)

    def step(self, force_demo: bool = False):
        settings = get_all_settings()
        if not force_demo and settings["mode"] != "DEMO":
            return

        self._tick_count += 1
        device = get_device_info()
        pump_on = bool(device.get("pump_status", False))

        # Natural drift
        if pump_on:
            self.soil_moisture = min(88.0, self.soil_moisture + random.uniform(1.1, 1.8))
            self.water_level = max(5.0, self.water_level - random.uniform(0.3, 0.55))
            batt_current = round(1.42 + random.uniform(-0.08, 0.08), 2)
            self.battery_voltage = max(10.9, self.battery_voltage - 0.008)
        else:
            self.soil_moisture = max(16.0, self.soil_moisture - random.uniform(0.15, 0.35))
            self.water_level = min(95.0, self.water_level + (0.02 if self._tick_count % 5 == 0 else 0.0))
            batt_current = round(0.34 + random.uniform(-0.03, 0.03), 2)
            self.battery_voltage = min(12.55, self.battery_voltage + 0.004)

        wave = math.sin(self._tick_count * 0.25)
        self.temperature = round(29.2 + wave * 1.4 + random.uniform(-0.15, 0.15), 1)
        self.humidity = round(67.5 - wave * 3.0 + random.uniform(-0.4, 0.4), 1)
        self.npk_n = round(44.0 + math.sin(self._tick_count * 0.1) * 1.5, 1)
        self.npk_p = round(29.0 + math.cos(self._tick_count * 0.1) * 1.0, 1)
        self.npk_k = round(34.0 + math.sin(self._tick_count * 0.12) * 1.2, 1)

        batt_level = compute_battery_percentage(self.battery_voltage)

        sensor_status = {
            "soil_moisture": "OK",
            "dht22": "OK",
            "water_level": "OK",
            "relay": "OK",
            "npk": "SIMULATED",
            "battery": "SIMULATED",
            "flow": "ESTIMATED",
        }
        simulated_sensors = {
            "soil_moisture": True,
            "temperature": True,
            "humidity": True,
            "water_level": True,
            "battery": True,
            "npk": True,
            "flow": True,
        }

        now_iso = utc_now_iso()
        with db_session() as conn:
            conn.execute(
                """
                INSERT INTO sensor_readings (
                    device_id, mode, soil_moisture, temperature, humidity, water_level,
                    battery_voltage, battery_current, battery_level, npk_n, npk_p, npk_k,
                    pump_status, sensor_status_json, simulated_sensors_json, is_valid, timestamp
                ) VALUES (?, 'DEMO', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
                """,
                (
                    Config.ESP32_DEVICE_ID,
                    round(self.soil_moisture, 1),
                    self.temperature,
                    self.humidity,
                    round(self.water_level, 1),
                    round(self.battery_voltage, 2),
                    batt_current,
                    batt_level,
                    self.npk_n,
                    self.npk_p,
                    self.npk_k,
                    1 if pump_on else 0,
                    json.dumps(sensor_status),
                    json.dumps(simulated_sensors),
                    now_iso,
                ),
            )

        if force_demo:
            return

        latest = get_latest_reading("DEMO")
        weather = get_weather_data(settings)
        evaluate_sensor_alerts(latest, weather, settings, mode="DEMO")

        # Safety stop if tank runs empty while pump is running in DEMO mode
        min_tank = float(settings.get("min_tank_level", 15))
        if pump_on and self.water_level <= min_tank:
            apply_pump_state_change(
                Config.ESP32_DEVICE_ID, "DEMO", False, outcome="SAFETY_STOP", moisture=self.soil_moisture
            )
            return

        # Automatic irrigation mode controller (if enabled in Settings)
        if settings.get("irrigation_control_mode") == "AUTO" and not get_pending_command():
            advice = advisor_engine.evaluate(
                latest, weather, settings, runtime_seconds=device.get("pump_runtime_seconds", 0)
            )
            if not pump_on and advice["should_irrigate"] and advice["can_start_pump"]:
                request_pump_command(Config.ESP32_DEVICE_ID, "ON")
            elif pump_on and not advice["should_irrigate"]:
                request_pump_command(Config.ESP32_DEVICE_ID, "OFF")


demo_simulator = DemoSimulator()
