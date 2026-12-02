"""Subject CRUD endpoints for the authenticated user."""

import math
from typing import Any
from uuid import UUID

import httpx
from flask import Blueprint, Response, g, jsonify, request
from postgrest import APIError

from backend.utils.request_auth import authenticated


subjects_bp = Blueprint("subjects", __name__, url_prefix="/api/subjects")
DIFFICULTIES = {"Easy", "Medium", "Hard"}
SUBJECT_FIELDS = (
    "code",
    "name",
    "instructor",
    "difficulty",
    "hoursPerWeek",
    "description",
)


def _error_response(message: str, status: int) -> tuple[Response, int]:
    return jsonify({"error": message}), status


def _database_error(error: APIError) -> tuple[Response, int]:
    if error.code == "42501":
        return _error_response("You are not allowed to perform this operation.", 403)
    if error.code == "23505":
        return _error_response("The subject conflicts with an existing record.", 409)
    if error.code in {"23503", "23514", "22P02"}:
        return _error_response("The subject data violates a database constraint.", 400)
    return _error_response("The database request could not be completed.", 502)


def _database_unavailable() -> tuple[Response, int]:
    return _error_response("The database service is temporarily unavailable.", 503)


def _request_data() -> dict[str, Any] | None:
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


def _validated_subject(data: dict[str, Any]) -> tuple[dict[str, Any] | None, dict[str, str]]:
    errors: dict[str, str] = {}
    values: dict[str, Any] = {}

    for field in ("code", "name", "instructor", "description"):
        value = data.get(field)
        if not isinstance(value, str) or not value.strip():
            errors[field] = f"{field} is required and must be a non-empty string."
        else:
            values[field] = value.strip()

    difficulty = data.get("difficulty")
    if not isinstance(difficulty, str) or difficulty not in DIFFICULTIES:
        errors["difficulty"] = "difficulty must be Easy, Medium, or Hard."
    else:
        values["difficulty"] = difficulty

    hours = data.get("hoursPerWeek")
    numeric_hours = None
    if not isinstance(hours, bool) and isinstance(hours, (int, float)):
        try:
            numeric_hours = float(hours)
        except OverflowError:
            pass
    if numeric_hours is None or not math.isfinite(numeric_hours) or not 0.5 <= numeric_hours <= 40:
        errors["hoursPerWeek"] = "hoursPerWeek must be a number from 0.5 to 40."
    else:
        values["hours_per_week"] = numeric_hours

    if errors:
        return None, errors

    values["code"] = values["code"].upper()
    return values, errors


def _subject_id(value: str) -> str | None:
    try:
        return str(UUID(value))
    except (ValueError, AttributeError):
        return None


def _serialize_subject(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "code": row["code"],
        "name": row["name"],
        "instructor": row["instructor"],
        "difficulty": row["difficulty"],
        "hoursPerWeek": float(row["hours_per_week"]),
        "description": row["description"],
        "created_at": row.get("created_at"),
        "updated_at": row.get("updated_at"),
    }


def _find_subject(subject_id: str) -> dict[str, Any] | None:
    rows = (
        g.supabase_client.table("subjects")
        .select("*")
        .eq("id", subject_id)
        .eq("user_id", g.user_id)
        .limit(1)
        .execute()
        .data
    )
    return rows[0] if rows else None


@subjects_bp.post("")
@authenticated
def create_subject() -> tuple[Response, int]:
    data = _request_data()
    if data is None:
        return _error_response("A JSON request body is required.", 400)
    values, errors = _validated_subject(data)
    if errors:
        return jsonify({"error": "Invalid subject data.", "fields": errors}), 400

    payload = {key: values[key] for key in SUBJECT_FIELDS if key != "hoursPerWeek"}
    payload["hours_per_week"] = values["hours_per_week"]
    payload["user_id"] = g.user_id

    try:
        rows = (
            g.supabase_client.table("subjects")
            .insert(payload)
            .select("*")
            .execute()
            .data
        )
    except APIError as error:
        return _database_error(error)
    except httpx.HTTPError:
        return _database_unavailable()

    if not rows:
        return _error_response("The database did not return the created subject.", 502)
    return jsonify({"subject": _serialize_subject(rows[0])}), 201


@subjects_bp.get("")
@authenticated
def list_subjects() -> tuple[Response, int]:
    try:
        rows = (
            g.supabase_client.table("subjects")
            .select("*")
            .eq("user_id", g.user_id)
            .order("created_at", desc=True)
            .execute()
            .data
        )
    except APIError as error:
        return _database_error(error)
    except httpx.HTTPError:
        return _database_unavailable()
    return jsonify({"subjects": [_serialize_subject(row) for row in rows]}), 200


@subjects_bp.get("/<subject_id>")
@authenticated
def get_subject(subject_id: str) -> tuple[Response, int] | Response:
    normalized_id = _subject_id(subject_id)
    if normalized_id is None:
        return _error_response("The subject ID must be a valid UUID.", 400)

    try:
        row = _find_subject(normalized_id)
    except APIError as error:
        return _database_error(error)
    except httpx.HTTPError:
        return _database_unavailable()
    if row is None:
        return _error_response("Subject not found.", 404)
    return jsonify({"subject": _serialize_subject(row)}), 200


@subjects_bp.put("/<subject_id>")
@authenticated
def update_subject(subject_id: str) -> tuple[Response, int] | Response:
    normalized_id = _subject_id(subject_id)
    if normalized_id is None:
        return _error_response("The subject ID must be a valid UUID.", 400)
    data = _request_data()
    if data is None:
        return _error_response("A JSON request body is required.", 400)
    values, errors = _validated_subject(data)
    if errors:
        return jsonify({"error": "Invalid subject data.", "fields": errors}), 400

    payload = {
        "code": values["code"],
        "name": values["name"],
        "instructor": values["instructor"],
        "difficulty": values["difficulty"],
        "hours_per_week": values["hours_per_week"],
        "description": values["description"],
    }
    try:
        rows = (
            g.supabase_client.table("subjects")
            .update(payload)
            .eq("id", normalized_id)
            .eq("user_id", g.user_id)
            .select("*")
            .execute()
            .data
        )
    except APIError as error:
        return _database_error(error)
    except httpx.HTTPError:
        return _database_unavailable()
    if not rows:
        return _error_response("Subject not found.", 404)
    return jsonify({"subject": _serialize_subject(rows[0])}), 200


@subjects_bp.delete("/<subject_id>")
@authenticated
def delete_subject(subject_id: str) -> tuple[Response, int] | Response:
    normalized_id = _subject_id(subject_id)
    if normalized_id is None:
        return _error_response("The subject ID must be a valid UUID.", 400)

    try:
        rows = (
            g.supabase_client.table("subjects")
            .delete()
            .eq("id", normalized_id)
            .eq("user_id", g.user_id)
            .select("id")
            .execute()
            .data
        )
    except APIError as error:
        return _database_error(error)
    except httpx.HTTPError:
        return _database_unavailable()
    if not rows:
        return _error_response("Subject not found.", 404)
    return Response(status=204)
