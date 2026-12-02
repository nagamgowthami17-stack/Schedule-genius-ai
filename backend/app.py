"""Flask application entry point."""

import os

from flask import Flask, jsonify
from flask_cors import CORS

from .routes.auth import auth_bp
from .routes.subjects import subjects_bp
from .routes.tasks import tasks_bp


def create_app() -> Flask:
    app = Flask(__name__)
    configured_origins = os.environ.get(
        "FRONTEND_ORIGINS",
        "http://localhost:5500,http://127.0.0.1:5500",
    )
    allowed_origins = [
        origin.strip()
        for origin in configured_origins.split(",")
        if origin.strip()
    ]
    CORS(
        app,
        resources={r"/api/*": {"origins": allowed_origins}},
        allow_headers=["Authorization", "Content-Type"],
    )
    app.register_blueprint(auth_bp)
    app.register_blueprint(subjects_bp)
    app.register_blueprint(tasks_bp)
    return app


app = create_app()
@app.route("/", methods=["GET"])
def home():
    return jsonify({
        "message": "Welcome to ScheduleGeniusAI!",
        "status": "Backend is running successfully",
        "health_check": "/api/health"
    }), 200
@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "message": "ScheduleGeniusAI backend is running"
    }), 200

if __name__ == "__main__":
    app.run()