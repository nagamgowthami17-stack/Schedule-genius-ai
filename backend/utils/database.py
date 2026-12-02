"""Supabase client configuration for backend services."""

import base64
import binascii
import json
import os
from functools import lru_cache

from supabase import Client, SupabaseException, create_client


class SupabaseConfigurationError(RuntimeError):
    """Raised when required Supabase environment configuration is unavailable."""


def _is_service_role_key(key: str) -> bool:
    if key.startswith("sb_secret_"):
        return True

    segments = key.split(".")
    if len(segments) != 3:
        return False

    encoded_payload = segments[1]
    padded_payload = encoded_payload + "=" * (-len(encoded_payload) % 4)
    try:
        claims = json.loads(base64.urlsafe_b64decode(padded_payload))
    except (binascii.Error, UnicodeDecodeError, ValueError):
        return False
    return isinstance(claims, dict) and claims.get("role") == "service_role"


@lru_cache(maxsize=1)
def get_supabase_client() -> Client:
    """Create and reuse the configured Supabase client."""
    supabase_url = os.environ.get("SUPABASE_URL", "").strip()
    supabase_key = os.environ.get("SUPABASE_KEY", "").strip()
    missing_variables = [
        name
        for name, value in (
            ("SUPABASE_URL", supabase_url),
            ("SUPABASE_KEY", supabase_key),
        )
        if not value
    ]

    if missing_variables:
        missing = ", ".join(missing_variables)
        raise SupabaseConfigurationError(
            f"Missing required Supabase environment variable(s): {missing}"
        )
    if _is_service_role_key(supabase_key):
        raise SupabaseConfigurationError(
            "SUPABASE_KEY must be a publishable or anon key, not a secret or service-role key."
        )

    try:
        return create_client(supabase_url, supabase_key)
    except SupabaseException as error:
        raise SupabaseConfigurationError(
            "The Supabase URL or API key configuration is invalid."
        ) from error


def create_supabase_auth_client() -> Client:
    """Create an isolated client for Auth calls that store session state."""
    configured_client = get_supabase_client()
    return create_client(
        str(configured_client.supabase_url), configured_client.supabase_key
    )


def create_supabase_user_client(access_token: str) -> Client:
    """Create an isolated client whose database requests use a user's JWT."""
    configured_client = get_supabase_client()
    user_client = create_client(
        str(configured_client.supabase_url), configured_client.supabase_key
    )
    user_client.postgrest.auth(access_token)
    return user_client
