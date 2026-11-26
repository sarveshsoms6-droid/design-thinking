import os
from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, ".env"))


class Config:
    PORT = int(os.getenv("PORT", "5000"))
    HOST = os.getenv("HOST", "0.0.0.0")
    DEBUG = os.getenv("FLASK_DEBUG", "false").lower() == "true"

    DB_PATH = os.getenv("AGROSAGE_DB_PATH", os.path.join(BASE_DIR, "agrosage.db"))

    # Single registered ESP32 for college demonstration
    ESP32_DEVICE_ID = os.getenv("ESP32_DEVICE_ID", "AGROSAGE_ESP32_01")
    ESP32_DEVICE_NAME = os.getenv("ESP32_DEVICE_NAME", "AgroSage Field Controller")

    # Connection heartbeat thresholds (seconds)
    RECONNECTING_AFTER_SECONDS = int(os.getenv("RECONNECTING_AFTER_SECONDS", "12"))
    DISCONNECTED_AFTER_SECONDS = int(os.getenv("DISCONNECTED_AFTER_SECONDS", "30"))

    # Pump acknowledgement timeout (seconds)
    PUMP_ACK_TIMEOUT_SECONDS = int(os.getenv("PUMP_ACK_TIMEOUT_SECONDS", "12"))

    # Estimated mini water pump flow rate when no pulse flow sensor is connected (L/min)
    ESTIMATED_PUMP_FLOW_LPM = float(os.getenv("ESTIMATED_PUMP_FLOW_LPM", "12.0"))

    # Weather API settings (OpenWeatherMap)
    WEATHER_API_KEY = os.getenv("WEATHER_API_KEY", "").strip()
    WEATHER_LOCATION = os.getenv("WEATHER_LOCATION", "Chennai").strip()
