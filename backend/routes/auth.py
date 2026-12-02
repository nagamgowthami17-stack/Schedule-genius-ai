"""Authentication endpoints backed by Supabase Auth."""

import re
from typing import Any

from flask import Blueprint, Response, jsonify, request
from supabase_auth.errors import AuthApiError, AuthRetryableError
from supabase_auth.types import User

from backend.utils.database import (
    SupabaseConfigurationError,
    create_supabase_auth_client,
    get_supabase_client,
)


auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")
EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


def _error_response(message: str, status: int) -> tuple[Response, int]:
    return jsonify({"error": message}), status


def _request_data() -> dict[str, Any] | None:
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


def _safe_user(user: User) -> dict[str, str | None]:
    metadata = user.user_metadata or {}
    full_name = metadata.get("full_name")
    return {
        "id": user.id,
        "email": user.email,
        "full_name": full_name if isinstance(full_name, str) else None,
    }


def _access_token() -> str | None:
    authorization = request.headers.get("Authorization", "").split()
    if len(authorization) != 2 or authorization[0].lower() != "bearer":
        return None
    return authorization[1]


def _auth_api_error(
    error: AuthApiError, operation: str
) -> tuple[Response, int]:
    if error.status == 429:
        return _error_response("Too many authentication attempts. Try again later.", 429)

    if 400 <= error.status < 500:
        if operation == "login":
            return _error_response("Invalid email or password.", 401)
        if operation in {"me", "logout"}:
            return _error_response("The access token is invalid or expired.", 401)
        return _error_response(
            "Registration could not be completed. Check the supplied details.",
            400,
        )

    return _error_response("Supabase authentication is temporarily unavailable.", 502)


def _service_unavailable() -> tuple[Response, int]:
    return _error_response("Authentication service is not configured.", 503)


@auth_bp.post("/register")
def register() -> tuple[Response, int]:
    data = _request_data()
    if data is None:
        return _error_response("A JSON request body is required.", 400)

    full_name = data.get("full_name")
    email = data.get("email")
    password = data.get("password")
    field_errors: dict[str, str] = {}

    if not isinstance(full_name, str) or len(full_name.strip()) < 2:
        field_errors["full_name"] = "Enter a full name of at least 2 characters."
    if not isinstance(email, str) or not EMAIL_PATTERN.fullmatch(email.strip()):
        field_errors["email"] = "Enter a valid email address."
    if (
        not isinstance(password, str)
        or len(password) < 8
        or not re.search(r"[A-Za-z]", password)
        or not re.search(r"\d", password)
    ):
        field_errors["password"] = (
            "Use at least 8 characters, including a letter and a number."
        )
    if field_errors:
        return jsonify({"error": "Invalid registration data.", "fields": field_errors}), 400

    try:
        auth_client = create_supabase_auth_client()
        response = auth_client.auth.sign_up(
            {
                "email": email.strip(),
                "password": password,
                "options": {"data": {"full_name": full_name.strip()}},
            }
        )
    except SupabaseConfigurationError:
        return _service_unavailable()
    except AuthApiError as error:
        return _auth_api_error(error, "register")
    except AuthRetryableError:
        return _error_response(
            "Supabase authentication is temporarily unavailable.", 503
        )

    if response.user is None:
        return _error_response("Supabase did not return user information.", 502)

    return (
        jsonify(
            {
                "message": "Registration successful.",
                "user": _safe_user(response.user),
                "email_confirmation_required": response.session is None,
            }
        ),
        201,
    )


@auth_bp.post("/login")
def login() -> tuple[Response, int]:
    data = _request_data()
    if data is None:
        return _error_response("A JSON request body is required.", 400)

    email = data.get("email")
    password = data.get("password")
    if not isinstance(email, str) or not EMAIL_PATTERN.fullmatch(email.strip()):
        return _error_response("A valid email address is required.", 400)
    if not isinstance(password, str) or not password:
        return _error_response("A password is required.", 400)

    try:
        auth_client = create_supabase_auth_client()
        response = auth_client.auth.sign_in_with_password(
            {"email": email.strip(), "password": password}
        )
    except SupabaseConfigurationError:
        return _service_unavailable()
    except AuthApiError as error:
        return _auth_api_error(error, "login")
    except AuthRetryableError:
        return _error_response(
            "Supabase authentication is temporarily unavailable.", 503
        )

    if response.user is None or response.session is None:
        return _error_response(
            "Email confirmation is required before login.", 403
        )

    return (
        jsonify(
            {
                "access_token": response.session.access_token,
                "token_type": response.session.token_type,
                "expires_in": response.session.expires_in,
                "user": _safe_user(response.user),
            }
        ),
        200,
    )


@auth_bp.get("/me")
def me() -> tuple[Response, int]:
    token = _access_token()
    if token is None:
        return _error_response("A Bearer access token is required.", 401)

    try:
        response = get_supabase_client().auth.get_user(token)
    except SupabaseConfigurationError:
        return _service_unavailable()
    except AuthApiError as error:
        return _auth_api_error(error, "me")
    except AuthRetryableError:
        return _error_response(
            "Supabase authentication is temporarily unavailable.", 503
        )

    if response is None or response.user is None:
        return _error_response("The access token is invalid or expired.", 401)

    return jsonify({"user": _safe_user(response.user)}), 200


@auth_bp.post("/logout")
def logout() -> tuple[Response, int]:
    token = _access_token()
    if token is None:
        return _error_response("A Bearer access token is required.", 401)

    try:
        get_supabase_client().auth.admin.sign_out(token, scope="local")
    except SupabaseConfigurationError:
        return _service_unavailable()
    except AuthApiError as error:
        return _auth_api_error(error, "logout")
    except AuthRetryableError:
        return _error_response(
            "Supabase authentication is temporarily unavailable.", 503
        )

    return jsonify({"message": "Logged out successfully."}), 200
