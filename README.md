# AgroSage AI – Smart Agriculture Web Dashboard

**AI-Based Smart Agriculture System for Sustainable Farming**  
Developed by First-Year EEE Students · **Chennai Institute of Technology**

AgroSage AI is a full-stack IoT agricultural monitoring and smart irrigation web application connecting a single **ESP32** over Wi-Fi to a **Python Flask + SQLite** backend and a **bilingual (English & Tamil / தமிழ்)** **React + Tailwind CSS** dashboard.

---

## 1. Architecture Overview

```text
+-----------------------+       HTTP REST (Wi-Fi)       +---------------------------+
|   ESP32 DevKit v1     | ----------------------------> |   Python Flask Backend    |
|  (AGROSAGE_ESP32_01)  |  POST /api/sensor-data        |  - Validation & Safety    |
|                       |  GET  /api/pump-command       |  - AI Irrigation Advisor  |
| - Soil Moisture (ADC) |  POST /api/pump-ack           |  - Weather API / Demo     |
| - DHT22 Temp/Humidity | <---------------------------- |  - SQLite Database        |
| - HC-SR04 Water Level |   Command Queue + Ack Check   |  - Demo Mode Simulator    |
| - Relay Pump Control  |                               +-------------+-------------+
+-----------------------+                                             |
                                                          REST + SSE  | (/api/stream)
                                                                      v
                                                        +-------------+-------------+
                                                        |   React + Tailwind UI     |
                                                        |  - English & Tamil (தமிழ்) |
                                                        |  - 10 Interactive Pages   |
                                                        |  - Recharts Live Graphs   |
                                                        +---------------------------+
```

---

## 2. Project Structure

```text
design thinking/
├── backend/
│   ├── app.py                     # Flask entry point & background simulator/watchdog
│   ├── config.py                  # Device ID, ports, timeouts & env loading
│   ├── database.py                # SQLite schema & settings helpers
│   ├── models.py                  # Sensor payload validation & battery estimator
│   ├── requirements.txt           # Python dependencies
│   ├── .env.example               # Optional OpenWeatherMap API key template
│   ├── ai/
│   │   └── irrigation_advisor.py  # Rule-based engine (structured for Random Forest)
│   ├── services/
│   │   ├── esp32_service.py       # Single ESP32 heartbeat, pump cmd queue & acks
│   │   ├── simulation_service.py  # Realistic DEMO mode sensor & pump simulator
│   │   ├── weather_service.py     # Weather API + Demo Weather fallback
│   │   └── alert_service.py       # Alert generation & deduplication
│   ├── routes/
│   │   └── api.py                 # REST endpoints, SSE /api/stream, CSV export
│   └── tests/
│       └── test_api.py            # Automated backend API & safety tests
├── frontend/
│   ├── package.json
│   ├── vite.config.js             # Proxies /api to http://127.0.0.1:5000
│   └── src/
│       ├── i18n/                  # Centralized EN + Tamil (தமிழ்) dictionary
│       ├── services/api.js        # Backend API client
│       ├── components/            # Reusable cards, modals, sidebar, field viz
│       └── pages/                 # All 10 dashboard pages
└── esp32/
    └── agrosage_esp32/
        ├── config.example.h       # Wi-Fi & laptop IP configuration template
        └── agrosage_esp32.ino     # Arduino sketch with relay ack & failsafe
```

---

## 3. ESP32 Wiring & Pin Mapping

| Component | ESP32 Pin | Notes |
|---|---|---|
| Capacitive Soil Moisture Sensor | `GPIO 34` (ADC1) | Analog output (`AOUT`) |
| DHT22 Temperature & Humidity | `GPIO 4` | Use 10k pull-up if bare sensor |
| HC-SR04 Ultrasonic `TRIG` | `GPIO 5` | 5V VCC, 3.3V divider on ECHO recommended |
| HC-SR04 Ultrasonic `ECHO` | `GPIO 18` | Echo pulse input |
| 1-Channel Relay Module (Pump) | `GPIO 26` | Configurable active-LOW / active-HIGH in `config.h` |
| NPK Sensor (Future) | RS485 / UART | Marked **SIMULATED** until wired |
| INA219 Battery Monitor (Future) | I2C (`GPIO 21/22`) | Marked **SIMULATED** until wired |
| Flow Sensor (Future) | Pulse GPIO | Water usage marked **ESTIMATED** until wired |

---

## 4. Exact Installation & Startup Commands (Windows PowerShell)

### Step A: Install & Start Backend (Terminal 1)

```powershell
cd "c:\Users\Peria Durai\Desktop\design thinking\backend"
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
python app.py
```

The Flask backend will start at `http://0.0.0.0:5000` (and automatically create `agrosage.db`).

*(Optional)* To use live weather instead of Demo Weather Data, copy `backend\.env.example` to `backend\.env` and fill in `WEATHER_API_KEY` (or enter it in the dashboard **Settings** page).

### Step B: Install & Start Frontend (Terminal 2)

```powershell
cd "c:\Users\Peria Durai\Desktop\design thinking\frontend"
npm install
npm run dev
```

Open your browser to: **http://localhost:5173**

---

## 5. Connecting Your ESP32 to the Windows Laptop

1. **Connect to the same Wi-Fi**: Connect both your Windows laptop and your ESP32 to the same Wi-Fi hotspot or router (2.4 GHz Wi-Fi — ESP32 does not support 5 GHz Wi-Fi).
2. **Find your laptop's local IP address**: Open PowerShell on Windows and run:
   ```powershell
   ipconfig
   ```
   Look under **Wireless LAN adapter Wi-Fi** for `IPv4 Address` (for example `192.168.1.25`).
3. **Configure the ESP32 sketch**:
   - Copy `esp32/agrosage_esp32/config.example.h` to `esp32/agrosage_esp32/config.h`.
   - Set `WIFI_SSID`, `WIFI_PASSWORD`, and `SERVER_HOST` (your laptop IPv4 address).
4. **Install Arduino libraries** in Arduino IDE (`Sketch -> Include Library -> Manage Libraries`):
   - `ArduinoJson`
   - `DHT sensor library` (and `Adafruit Unified Sensor`)
5. **Upload `agrosage_esp32.ino`** to your ESP32 board and open **Serial Monitor (115200 baud)**.
6. **Allow Port 5000 through Windows Firewall** if prompted when `python app.py` starts, or run an inbound rule for TCP port 5000 on Private networks so the ESP32 can reach the laptop.

---

## 6. Switching Between DEMO and LIVE Modes

- Click the mode pill in the top navigation bar (**Demo Simulation Mode** ↔ **Live Hardware Mode**), or change it inside **Settings**.
- **DEMO Mode**: Generates smooth, realistic soil drying, irrigation recovery, tank drainage, and weather interactions even with no ESP32 plugged in.
- **LIVE Mode**: Displays actual ESP32 readings (`AGROSAGE_ESP32_01`) and enforces real hardware acknowledgement (`POST /api/pump-ack`) before marking the pump **ON**. Simulated future modules (NPK, INA219 battery, flow volume) always keep explicit `SIMULATED` / `ESTIMATED` badges.

---

## 7. Testing API Communication (Without Hardware)

You can simulate an ESP32 from PowerShell while in **LIVE** mode:

```powershell
# 1. Send a live ESP32 sensor reading
Invoke-RestMethod -Uri "http://localhost:5000/api/sensor-data" -Method Post -ContentType "application/json" -Body '{
  "device_id": "AGROSAGE_ESP32_01",
  "soil_moisture": 29,
  "temperature": 30.5,
  "humidity": 65,
  "water_level": 78,
  "pump_status": false
}'

# 2. Check pending pump commands queued by the dashboard
Invoke-RestMethod -Uri "http://localhost:5000/api/pump-command?device_id=AGROSAGE_ESP32_01"

# 3. Acknowledge a command (replace cmd_xxx with command_id from step 2)
Invoke-RestMethod -Uri "http://localhost:5000/api/pump-ack" -Method Post -ContentType "application/json" -Body '{
  "device_id": "AGROSAGE_ESP32_01",
  "command_id": "cmd_xxx",
  "applied": true,
  "pump_status": true,
  "message": "Relay ON confirmed"
}'
```

### Run Automated Backend Tests

```powershell
cd "c:\Users\Peria Durai\Desktop\design thinking\backend"
.\venv\Scripts\python.exe -m pytest -v
```

---

## 8. Troubleshooting

- **ESP32 connects to Wi-Fi but `POST /api/sensor-data` fails (`-1` or timeout)**:
  - Check that `SERVER_HOST` in `config.h` matches your current `ipconfig` IPv4 address.
  - Ensure Windows Defender Firewall allows Python on port `5000` (Private network) and your Wi-Fi network profile is set to **Private** (or allow port 5000 inbound).
  - Verify your hotspot is **2.4 GHz** (ESP32 cannot join 5 GHz-only networks).
- **Dashboard shows "Waiting for ESP32 Confirmation..." and then times out**:
  - Make sure `DEVICE_ID` in `config.h` is `"AGROSAGE_ESP32_01"`.
  - Check Arduino Serial Monitor at `115200` baud to verify whether the command was blocked by a local ultrasonic low-tank safety check.
- **DHT22 shows Sensor Fault**:
  - Verify `GPIO 4` wiring and 3.3V power; `NaN` readings are intentionally blocked by AgroSage safety rules rather than displaying false numbers.
