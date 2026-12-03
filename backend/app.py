
import os
import threading
import time
import logging

from flask import Flask
from flask_cors import CORS

from config import Config
from database import init_db
from routes.api import api_bp
from services.esp32_service import check_timeouts_and_safety
from services.simulation_service import demo_simulator


# --------------------------------------------------
# LOGGING CONFIGURATION
# --------------------------------------------------

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


# --------------------------------------------------
# BACKGROUND WORKER
# --------------------------------------------------

def _background_worker():
    """
    Runs continuous background tasks during local development.

    IMPORTANT:
    This worker is disabled on Vercel because Vercel
    uses serverless functions that cannot guarantee
    continuous background execution.
    """

    tick = 0

    while True:
        try:
            # Check ESP32 communication timeouts and safety
            check_timeouts_and_safety()

            # Generate demo sensor readings every 3 seconds
            if tick % 3 == 0:
                demo_simulator.step()

        except Exception:
            logger.exception("Background worker error")

        tick += 1
        time.sleep(1.0)


# --------------------------------------------------
# FLASK APPLICATION FACTORY
# --------------------------------------------------

def create_app(start_background=True):

    app = Flask(__name__)

    # CORS configuration
    # Restrict allowed origins to your Vercel domain
    # after deployment is complete.
    CORS(app)

    # Register existing API routes
    app.register_blueprint(api_bp)

    # Initialize database
    init_db()

    # Initialize demo simulator
    demo_simulator.seed_if_empty()

    # Start background worker only when explicitly enabled
    if (
        start_background
        and not os.environ.get("VERCEL")
        and not os.environ.get("AGROSAGE_DISABLE_BG")
    ):

        worker = threading.Thread(
            target=_background_worker,
            daemon=True
        )

        worker.start()

        logger.info("AgroSage background worker started")

    return app


# --------------------------------------------------
# VERCEL APPLICATION ENTRY POINT
# --------------------------------------------------

# Vercel imports this variable to serve the Flask API.
# Background processing is disabled here.

app = create_app(start_background=False)


# --------------------------------------------------
# LOCAL DEVELOPMENT
# --------------------------------------------------

if __name__ == "__main__":

    application = create_app(start_background=True)

    logger.info(
        "AgroSage AI Backend running at http://%s:%s",
        Config.HOST,
        Config.PORT
    )

    application.run(
        host=Config.HOST,
        port=Config.PORT,
        debug=Config.DEBUG,
        threaded=True,
        use_reloader=False
    )
