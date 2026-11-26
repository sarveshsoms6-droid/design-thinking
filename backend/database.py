import json
import sqlite3
from datetime import datetime, timezone
from contextlib import contextmanager
from config import Config

DEFAULT_SETTINGS = {
    "mode": "DEMO",
    "irrigation_control_mode": "MANUAL",
    "soil_moisture_threshold": "35",
    "max_pump_runtime_minutes": "15",
    "min_tank_level": "15",
    "weather_location": Config.WEATHER_LOCATION or "Chennai",
    "weather_api_key": "",
}


def utc_now_iso():
    return datetime.now(timezone.utc).isoformat()


def get_connection():
    conn = sqlite3.connect(Config.DB_PATH, check_same_thread=False, timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    return conn


@contextmanager
def db_session():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    with db_session() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS sensor_readings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id TEXT NOT NULL,
                mode TEXT NOT NULL,
                soil_moisture REAL,
                temperature REAL,
                humidity REAL,
                water_level REAL,
                battery_voltage REAL,
                battery_current REAL,
                battery_level REAL,
                npk_n REAL,
                npk_p REAL,
                npk_k REAL,
                pump_status INTEGER NOT NULL DEFAULT 0,
                sensor_status_json TEXT NOT NULL DEFAULT '{}',
                simulated_sensors_json TEXT NOT NULL DEFAULT '{}',
                is_valid INTEGER NOT NULL DEFAULT 1,
                timestamp TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_readings_mode_ts
            ON sensor_readings (mode, id DESC);

            CREATE TABLE IF NOT EXISTS devices (
                device_id TEXT PRIMARY KEY,
                device_name TEXT NOT NULL,
                ip_address TEXT,
                wifi_rssi INTEGER,
                firmware_version TEXT,
                last_heartbeat TEXT,
                sensor_status_json TEXT NOT NULL DEFAULT '{}',
                pump_status INTEGER NOT NULL DEFAULT 0,
                pump_started_at TEXT,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS pump_commands (
                command_id TEXT PRIMARY KEY,
                device_id TEXT NOT NULL,
                command TEXT NOT NULL,
                mode TEXT NOT NULL,
                status TEXT NOT NULL,
                emergency INTEGER NOT NULL DEFAULT 0,
                requested_at TEXT NOT NULL,
                acked_at TEXT,
                error_message TEXT
            );

            CREATE TABLE IF NOT EXISTS irrigation_sessions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                device_id TEXT NOT NULL,
                mode TEXT NOT NULL,
                start_time TEXT NOT NULL,
                end_time TEXT,
                duration_seconds INTEGER NOT NULL DEFAULT 0,
                outcome TEXT NOT NULL,
                moisture_before REAL,
                moisture_after REAL,
                estimated_water_liters REAL NOT NULL DEFAULT 0,
                flow_sensor_connected INTEGER NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                alert_type TEXT NOT NULL,
                severity TEXT NOT NULL,
                mode TEXT NOT NULL,
                params_json TEXT NOT NULL DEFAULT '{}',
                message TEXT NOT NULL,
                acknowledged INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )

        # Seed default settings
        for key, value in DEFAULT_SETTINGS.items():
            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)",
                (key, str(value)),
            )

        # Register single ESP32 device record
        conn.execute(
            """
            INSERT OR IGNORE INTO devices (
                device_id, device_name, ip_address, wifi_rssi, firmware_version,
                last_heartbeat, sensor_status_json, pump_status, pump_started_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                Config.ESP32_DEVICE_ID,
                Config.ESP32_DEVICE_NAME,
                None,
                None,
                "v1.0.0-esp32",
                None,
                json.dumps({
                    "soil_moisture": "WAITING",
                    "dht22": "WAITING",
                    "water_level": "WAITING",
                    "relay": "WAITING",
                    "npk": "SIMULATED",
                    "battery": "SIMULATED",
                    "flow": "ESTIMATED",
                }),
                0,
                None,
                utc_now_iso(),
            ),
        )


def get_all_settings():
    with db_session() as conn:
        rows = conn.execute("SELECT key, value FROM settings").fetchall()
    raw = {row["key"]: row["value"] for row in rows}
    return {
        "mode": raw.get("mode", "DEMO"),
        "irrigation_control_mode": raw.get("irrigation_control_mode", "MANUAL"),
        "soil_moisture_threshold": float(raw.get("soil_moisture_threshold", 35)),
        "max_pump_runtime_minutes": int(float(raw.get("max_pump_runtime_minutes", 15))),
        "min_tank_level": float(raw.get("min_tank_level", 15)),
        "weather_location": raw.get("weather_location", "Chennai"),
        "weather_api_key": raw.get("weather_api_key", ""),
    }


def update_settings_values(updates):
    allowed_keys = set(DEFAULT_SETTINGS.keys())
    with db_session() as conn:
        for key, value in updates.items():
            if key in allowed_keys:
                conn.execute(
                    """
                    INSERT INTO settings (key, value) VALUES (?, ?)
                    ON CONFLICT(key) DO UPDATE SET value = excluded.value
                    """,
                    (key, str(value)),
                )
    return get_all_settings()
