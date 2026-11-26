import time
from datetime import datetime, timedelta
import requests
from config import Config

_WEATHER_CACHE = {
    "key": None,
    "expires_at": 0.0,
    "data": None,
}


def _build_demo_weather(location: str) -> dict:
    """Return realistic Chennai/Tamil Nadu agricultural demo weather data."""
    now = datetime.now()
    hour = now.hour

    # Smooth realistic tropical diurnal profile
    base_temp = 31.0 if 11 <= hour <= 16 else 27.5
    base_hum = 66.0 if 11 <= hour <= 16 else 76.0
    # Vary rain slightly by hour so demo stays interesting without fake erratic jumps
    rain_prob = 20 if hour < 17 else 30
    condition = "Partly Cloudy" if rain_prob < 40 else "Light Rain"

    forecast = []
    for i in range(8):
        slot_dt = now + timedelta(hours=i * 3)
        slot_hr = slot_dt.hour
        t_val = round(26.5 + (6.0 if 10 <= slot_hr <= 16 else 1.5) - (i % 2) * 0.5, 1)
        r_prob = 15 + ((slot_hr * 7 + i * 5) % 35)
        forecast.append(
            {
                "label": slot_dt.strftime("%H:%M"),
                "temperature": t_val,
                "humidity": round(64 + (r_prob * 0.35)),
                "rain_probability": r_prob,
                "rain_mm": round(max(0.0, (r_prob - 30) * 0.12), 1),
            }
        )

    return {
        "location": location or "Chennai",
        "source": "DEMO_WEATHER",
        "current": {
            "temperature": base_temp,
            "humidity": base_hum,
            "rain_probability": rain_prob,
            "wind_speed": 11.4,
            "expected_rain_mm": 0.8 if rain_prob >= 30 else 0.0,
            "condition": condition,
        },
        "forecast": forecast,
    }


def _map_owm_condition(main_str: str) -> str:
    m = (main_str or "").lower()
    if "thunder" in m:
        return "Thunderstorm Risk"
    if "rain" in m or "drizzle" in m:
        return "Moderate Rain"
    if "cloud" in m:
        return "Partly Cloudy"
    if "clear" in m:
        return "Clear Sky"
    return "Humid & Warm"


def get_weather_data(settings: dict) -> dict:
    api_key = Config.WEATHER_API_KEY or (settings.get("weather_api_key") or "").strip()
    location = (settings.get("weather_location") or Config.WEATHER_LOCATION or "Chennai").strip()

    if not api_key:
        return _build_demo_weather(location)

    cache_key = f"{location}:{api_key[:6]}"
    now_ts = time.time()
    if _WEATHER_CACHE["key"] == cache_key and _WEATHER_CACHE["expires_at"] > now_ts and _WEATHER_CACHE["data"]:
        return _WEATHER_CACHE["data"]

    try:
        curr_resp = requests.get(
            "https://api.openweathermap.org/data/2.5/weather",
            params={"q": location, "appid": api_key, "units": "metric"},
            timeout=5,
        )
        curr_resp.raise_for_status()
        curr_json = curr_resp.json()

        fc_resp = requests.get(
            "https://api.openweathermap.org/data/2.5/forecast",
            params={"q": location, "appid": api_key, "units": "metric", "cnt": 8},
            timeout=5,
        )
        fc_resp.raise_for_status()
        fc_json = fc_resp.json()

        forecast = []
        max_rain_prob = 0
        total_rain_mm = 0.0
        for item in fc_json.get("list", [])[:8]:
            pop = round(float(item.get("pop", 0)) * 100)
            rain_3h = float(item.get("rain", {}).get("3h", 0.0))
            max_rain_prob = max(max_rain_prob, pop)
            total_rain_mm += rain_3h
            dt_txt = item.get("dt_txt", "")
            label = dt_txt[11:16] if len(dt_txt) >= 16 else ""
            forecast.append(
                {
                    "label": label,
                    "temperature": round(float(item["main"]["temp"]), 1),
                    "humidity": round(float(item["main"]["humidity"])),
                    "rain_probability": pop,
                    "rain_mm": round(rain_3h, 1),
                }
            )

        weather_main = (curr_json.get("weather") or [{}])[0].get("main", "Clear")
        wind_ms = float(curr_json.get("wind", {}).get("speed", 0.0))

        data = {
            "location": curr_json.get("name") or location,
            "source": "OPENWEATHERMAP",
            "current": {
                "temperature": round(float(curr_json["main"]["temp"]), 1),
                "humidity": round(float(curr_json["main"]["humidity"])),
                "rain_probability": max_rain_prob,
                "wind_speed": round(wind_ms * 3.6, 1),
                "expected_rain_mm": round(total_rain_mm, 1),
                "condition": _map_owm_condition(weather_main),
            },
            "forecast": forecast,
        }

        _WEATHER_CACHE["key"] = cache_key
        _WEATHER_CACHE["expires_at"] = now_ts + 600
        _WEATHER_CACHE["data"] = data
        return data
    except Exception:
        # Safe fallback to clearly labeled demo weather when external API fails
        return _build_demo_weather(location)
