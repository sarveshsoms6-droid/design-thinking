#ifndef AGROSAGE_CONFIG_H
#define AGROSAGE_CONFIG_H

// ============================================================================
// AgroSage AI - ESP32 Configuration Template
// INSTRUCTIONS FOR STUDENTS:
//   1. Copy this file and save it as "config.h" in this same folder.
//   2. Replace YOUR_WIFI_SSID and YOUR_WIFI_PASSWORD with your Wi-Fi details.
//      (Your laptop running the Flask backend MUST be on this same Wi-Fi!)
//   3. Run `ipconfig` in Windows PowerShell to find your laptop's IPv4 address
//      and paste it into SERVER_HOST below.
//   4. Never commit config.h (with real Wi-Fi passwords) to GitHub.
// ============================================================================

#define WIFI_SSID       "YOUR_WIFI_SSID"
#define WIFI_PASSWORD   "YOUR_WIFI_PASSWORD"

// Windows laptop IPv4 running AgroSage AI Flask Backend (port 5000)
#define SERVER_HOST     "192.168.1.100"
#define SERVER_PORT     5000

// Single registered device ID (must match backend config.py)
#define DEVICE_ID       "AGROSAGE_ESP32_01"
#define FIRMWARE_VER    "v1.0.0-esp32"

// ---------------- Pin Mapping ----------------
#define PIN_SOIL_ADC    34   // Capacitive soil moisture analog pin (ADC1)
#define PIN_DHT22       4    // DHT22 temperature & humidity data pin
#define PIN_TRIG        5    // HC-SR04 Ultrasonic TRIG
#define PIN_ECHO        18   // HC-SR04 Ultrasonic ECHO
#define PIN_RELAY_PUMP  26   // Relay control pin for mini water pump

// Most blue/green 5V relay modules turn ON when GPIO is LOW (active-low).
// Set to false if your relay turns ON when GPIO is HIGH.
#define RELAY_ACTIVE_LOW true

// ---------------- Sensor Calibration ----------------
// Measure ADC reading in dry air (~3200) and submerged in water (~1350)
#define SOIL_DRY_RAW    3200
#define SOIL_WET_RAW    1350

// Water tank geometry (distance in cm from ultrasonic sensor to water surface)
#define TANK_EMPTY_CM   28.0
#define TANK_FULL_CM    5.0
#define MIN_SAFE_TANK_PCT 15.0

#endif
