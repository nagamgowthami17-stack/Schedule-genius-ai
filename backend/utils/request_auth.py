"""Shared bearer-token authentication for user-scoped API routes."""

from functools import wraps
from typing import Any, Callable

import httpx
from flask import Response, g, jsonify, request
from postgrest import APIError
from supabase_auth.errors import AuthApiError, AuthRetryableError

from backend.utils.database import (
    SupabaseConfigurationError,
    create_supabase_user_client,
)


def _error_response(message: str, status: int) -> tuple[Response, int]:
    return jsonify({"error": message}), status


def _access_token() -> str | None:
    authorization = request.headers.get("Authorization", "").split()
    if len(authorization) != 2 or authorization[0].lower() != "bearer":
        return None
    return authorization[1]


def authenticated(
    view: Callable[..., Any],
) -> Callable[..., Any]:
    @wraps(view)
    def wrapped(*args: Any, **kwargs: Any) -> Any:
        token = _access_token()
        if token is None:
            return _error_response("A Bearer access token is required.", 401)

        try:
            client = create_supabase_user_client(token)
            response = client.auth.get_user(token)
        except SupabaseConfigurationError:
            return _error_response("Authentication service is not configured.", 503)
        except AuthApiError:
            return _error_response("The access token is invalid or expired.", 401)
        except AuthRetryableError:
            return _error_response(
                "Supabase authentication is temporarily unavailable.", 503
            )
        except httpx.HTTPError:
            return _error_response(
                "Supabase authentication is temporarily unavailable.", 503
            )
        except APIError:
            return _error_response(
                "Supabase authentication is temporarily unavailable.", 503
            )

        if response is None or response.user is None:
            return _error_response("The access token is invalid or expired.", 401)

        g.user_id = str(response.user.id)
        g.supabase_client = client
        return view(*args, **kwargs)

    return wrapped
