/*
 * AgroSage AI – Smart Agriculture ESP32 Firmware
 * Developed for 1st Year EEE Project · Chennai Institute of Technology
 *
 * Required Arduino Libraries (install via Arduino IDE Library Manager):
 *   1. ArduinoJson (by Benoit Blanchon, v6 or v7)
 *   2. DHT sensor library (by Adafruit) + Adafruit Unified Sensor
 *
 * Setup:
 *   Copy config.example.h to config.h and configure Wi-Fi + Laptop IP.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include "config.h"

#define DHTTYPE DHT22
DHT dht(PIN_DHT22, DHTTYPE);

const unsigned long SENSOR_INTERVAL_MS = 3000;   // Send sensor data every 3s
const unsigned long CMD_POLL_INTERVAL_MS = 1200; // Check pump commands every 1.2s
const unsigned long WIFI_FAILSAFE_MS = 15000;    // Shut pump OFF if Wi-Fi lost > 15s

unsigned long lastSensorPost = 0;
unsigned long lastCmdPoll = 0;
unsigned long wifiLostSince = 0;

bool pumpState = false;
String lastProcessedCommandId = "";

String baseUrl() {
  return String("http://") + SERVER_HOST + ":" + String(SERVER_PORT);
}

void setPumpRelay(bool turnOn) {
  pumpState = turnOn;
  if (RELAY_ACTIVE_LOW) {
    digitalWrite(PIN_RELAY_PUMP, turnOn ? LOW : HIGH);
  } else {
    digitalWrite(PIN_RELAY_PUMP, turnOn ? HIGH : LOW);
  }
  Serial.printf("[RELAY] Pump set to %s\n", turnOn ? "ON" : "OFF");
}

void connectWiFi() {
  if (WiFi.status() == WL_CONNECTED) {
    wifiLostSince = 0;
    return;
  }

  if (wifiLostSince == 0) {
    wifiLostSince = millis();
  }

  // Failsafe: never leave pump running unattended if Wi-Fi stays disconnected
  if (pumpState && (millis() - wifiLostSince > WIFI_FAILSAFE_MS)) {
    Serial.println("[SAFETY] Wi-Fi lost >15s while pump running -> emergency OFF");
    setPumpRelay(false);
  }

  Serial.print("[WiFi] Connecting to ");
  Serial.println(WIFI_SSID);
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long startAttempt = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - startAttempt < 8000) {
    delay(300);
    Serial.print(".");
  }
  Serial.println();

  if (WiFi.status() == WL_CONNECTED) {
    wifiLostSince = 0;
    Serial.print("[WiFi] Connected! ESP32 IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println("[WiFi] Connection attempt timed out, will retry...");
  }
}

// Returns -1.0 if sensor looks disconnected/invalid
float readSoilMoisturePct() {
  long sum = 0;
  for (int i = 0; i < 8; i++) {
    sum += analogRead(PIN_SOIL_ADC);
    delay(10);
  }
  int raw = sum / 8;

  // Open-circuit / short-circuit sanity check
  if (raw < 50 || raw > 4090) {
    return -1.0;
  }

  float pct = map(raw, SOIL_DRY_RAW, SOIL_WET_RAW, 0, 100);
  return constrain(pct, 0.0, 100.0);
}

// Returns -1.0 if ultrasonic timeout
float readWaterLevelPct() {
  digitalWrite(PIN_TRIG, LOW);
  delayMicroseconds(2);
  digitalWrite(PIN_TRIG, HIGH);
  delayMicroseconds(10);
  digitalWrite(PIN_TRIG, LOW);

  unsigned long duration = pulseIn(PIN_ECHO, HIGH, 30000); // 30ms timeout
  if (duration == 0) {
    return -1.0;
  }

  float distCm = (duration * 0.0343) / 2.0;
  float pct = ((TANK_EMPTY_CM - distCm) / (TANK_EMPTY_CM - TANK_FULL_CM)) * 100.0;
  return constrain(pct, 0.0, 100.0);
}

void sendPumpAck(const String& commandId, bool applied, const String& msg) {
  if (WiFi.status() != WL_CONNECTED || commandId.length() == 0) return;

  HTTPClient http;
  http.begin(baseUrl() + "/api/pump-ack");
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(4000);

  StaticJsonDocument<256> doc;
  doc["device_id"] = DEVICE_ID;
  doc["command_id"] = commandId;
  doc["applied"] = applied;
  doc["pump_status"] = pumpState;
  doc["message"] = msg;

  String body;
  serializeJson(doc, body);

  int code = http.POST(body);
  Serial.printf("[ACK] Sent ack for %s -> HTTP %d\n", commandId.c_str(), code);
  http.end();
}

void handleIncomingCommand(JsonObject cmdObj) {
  if (cmdObj.isNull()) return;
  String commandId = cmdObj["command_id"] | "";
  String command = cmdObj["command"] | "";
  bool emergency = cmdObj["emergency"] | false;

  if (commandId.length() == 0 || commandId == lastProcessedCommandId) {
    return;
  }
  lastProcessedCommandId = commandId;

  if (command == "OFF") {
    setPumpRelay(false);
    sendPumpAck(commandId, true, emergency ? "Emergency relay OFF applied" : "Relay OFF applied");
    return;
  }

  if (command == "ON") {
    // Local hardware safety check before activating relay
    float tankPct = readWaterLevelPct();
    if (tankPct < 0) {
      setPumpRelay(false);
      sendPumpAck(commandId, false, "Rejected: Ultrasonic water-level sensor fault");
      return;
    }
    if (tankPct <= MIN_SAFE_TANK_PCT) {
      setPumpRelay(false);
      sendPumpAck(commandId, false, "Rejected: Water tank below minimum safe level");
      return;
    }

    setPumpRelay(true);
    sendPumpAck(commandId, true, "Relay ON confirmed by ESP32");
  }
}

void pollPumpCommand() {
  if (WiFi.status() != WL_CONNECTED) return;

  HTTPClient http;
  String url = baseUrl() + "/api/pump-command?device_id=" + DEVICE_ID;
  http.begin(url);
  http.setTimeout(3000);

  int code = http.GET();
  if (code == 200) {
    String payload = http.getString();
    StaticJsonDocument<512> doc;
    if (!deserializeJson(doc, payload)) {
      if (doc["has_command"] | false) {
        JsonObject cmdObj = doc["command"].as<JsonObject>();
        handleIncomingCommand(cmdObj);
      }
    }
  }
  http.end();
}

void postSensorReadings() {
  if (WiFi.status() != WL_CONNECTED) return;

  float soil = readSoilMoisturePct();
  float temp = dht.readTemperature();
  float hum = dht.readHumidity();
  float tank = readWaterLevelPct();

  StaticJsonDocument<768> doc;
  doc["device_id"] = DEVICE_ID;
  doc["ip_address"] = WiFi.localIP().toString();
  doc["rssi"] = WiFi.RSSI();
  doc["firmware_version"] = FIRMWARE_VER;
  doc["pump_status"] = pumpState;

  if (soil >= 0) doc["soil_moisture"] = round(soil * 10) / 10.0;
  else doc["soil_moisture"] = nullptr;

  if (!isnan(temp)) doc["temperature"] = round(temp * 10) / 10.0;
  else doc["temperature"] = nullptr;

  if (!isnan(hum)) doc["humidity"] = round(hum * 10) / 10.0;
  else doc["humidity"] = nullptr;

  if (tank >= 0) doc["water_level"] = round(tank * 10) / 10.0;
  else doc["water_level"] = nullptr;

  // Mark optional future hardware modules as simulated until physically wired
  JsonObject sim = doc.createNestedObject("simulated_sensors");
  sim["soil_moisture"] = false;
  sim["temperature"] = false;
  sim["humidity"] = false;
  sim["water_level"] = false;
  sim["battery"] = true;
  sim["npk"] = true;
  sim["flow"] = true;

  String jsonBody;
  serializeJson(doc, jsonBody);

  HTTPClient http;
  http.begin(baseUrl() + "/api/sensor-data");
  http.addHeader("Content-Type", "application/json");
  http.setTimeout(4000);

  int code = http.POST(jsonBody);
  Serial.printf("[POST] /api/sensor-data -> HTTP %d\n", code);

  if (code == 200) {
    String resp = http.getString();
    StaticJsonDocument<512> respDoc;
    if (!deserializeJson(respDoc, resp)) {
      if (!respDoc["pending_command"].isNull()) {
        JsonObject cmdObj = respDoc["pending_command"].as<JsonObject>();
        handleIncomingCommand(cmdObj);
      }
    }
  }
  http.end();
}

void setup() {
  Serial.begin(115200);
  delay(200);

  pinMode(PIN_RELAY_PUMP, OUTPUT);
  setPumpRelay(false); // Always start with pump safely OFF

  pinMode(PIN_TRIG, OUTPUT);
  pinMode(PIN_ECHO, INPUT);
  dht.begin();

  connectWiFi();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
    delay(500);
    return;
  }

  unsigned long now = millis();

  if (now - lastCmdPoll >= CMD_POLL_INTERVAL_MS) {
    lastCmdPoll = now;
    pollPumpCommand();
  }

  if (now - lastSensorPost >= SENSOR_INTERVAL_MS) {
    lastSensorPost = now;
    postSensorReadings();
  }
}
