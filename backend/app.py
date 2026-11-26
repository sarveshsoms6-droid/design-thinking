import os
import threading
import time
from flask import Flask
from flask_cors import CORS
from config import Config
from database import init_db
from routes.api import api_bp
from services.esp32_service import check_timeouts_and_safety
from services.simulation_service import demo_simulator


def _background_worker():
    tick = 0
    while True:
        try:
            check_timeouts_and_safety()
            # Generate realistic demo samples every 3 seconds when in DEMO mode
            if tick % 3 == 0:
                demo_simulator.step()
        except Exception:
            pass
        tick += 1
        time.sleep(1.0)


def create_app(start_background: bool = True) -> Flask:
    app = Flask(__name__)
    CORS(app)
    app.register_blueprint(api_bp)

    init_db()
    demo_simulator.seed_if_empty()

    if start_background and not os.environ.get("AGROSAGE_DISABLE_BG"):
        t = threading.Thread(target=_background_worker, daemon=True)
        t.start()

    return app


if __name__ == "__main__":
    application = create_app(start_background=True)
    print(f"AgroSage AI Backend running on http://{Config.HOST}:{Config.PORT}")
    application.run(
        host=Config.HOST,
        port=Config.PORT,
        debug=Config.DEBUG,
        threaded=True,
        use_reloader=False,
    )
