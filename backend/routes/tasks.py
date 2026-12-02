"""Task CRUD endpoints for the authenticated user."""

import math
import re
from datetime import date
from typing import Any
from uuid import UUID

import httpx
from flask import Blueprint, Response, g, jsonify, request
from postgrest import APIError

from backend.utils.request_auth import authenticated


tasks_bp = Blueprint("tasks", __name__, url_prefix="/api/tasks")
TASK_TYPES = {"Assignment", "Exam", "Study", "Project"}
PRIORITIES = {"High", "Medium", "Low"}
STATUSES = {"Pending", "In Progress", "Completed"}
DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def _error_response(message: str, status: int) -> tuple[Response, int]:
    return jsonify({"error": message}), status


def _database_error(error: APIError) -> tuple[Response, int]:
    if error.code == "42501":
        return _error_response("You are not allowed to perform this operation.", 403)
    if error.code == "23505":
        return _error_response("The task conflicts with an existing record.", 409)
    if error.code in {"23503", "23514", "22P02"}:
        return _error_response("The task data violates a database constraint.", 400)
    return _error_response("The database request could not be completed.", 502)


def _database_unavailable() -> tuple[Response, int]:
    return _error_response("The database service is temporarily unavailable.", 503)


def _request_data() -> dict[str, Any] | None:
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else None


def _required_text(data: dict[str, Any], field: str, errors: dict[str, str]) -> str | None:
    value = data.get(field)
    if not isinstance(value, str) or not value.strip():
        errors[field] = f"{field} is required and must be a non-empty string."
        return None
    return value.strip()


def _validated_task(data: dict[str, Any]) -> tuple[dict[str, Any] | None, dict[str, str]]:
    errors: dict[str, str] = {}
    values: dict[str, Any] = {}
    for field in ("title", "description", "subject"):
        value = _required_text(data, field, errors)
        if value is not None:
            values[field] = value

    for field, allowed in (
        ("type", TASK_TYPES),
        ("priority", PRIORITIES),
        ("status", STATUSES),
    ):
        value = data.get(field)
        if not isinstance(value, str) or value not in allowed:
            errors[field] = f"{field} has an unsupported value."
        else:
            values[field] = value

    start_date = data.get("startDate")
    deadline = data.get("deadline")
    parsed_start = None
    parsed_deadline = None
    if start_date not in (None, ""):
        if not isinstance(start_date, str) or not DATE_PATTERN.fullmatch(start_date):
            errors["startDate"] = "startDate must be an ISO date or empty."
        else:
            try:
                parsed_start = date.fromisoformat(start_date)
            except ValueError:
                errors["startDate"] = "startDate must be a valid calendar date."
    if not isinstance(deadline, str) or not DATE_PATTERN.fullmatch(deadline):
        errors["deadline"] = "deadline must be an ISO date."
    else:
        try:
            parsed_deadline = date.fromisoformat(deadline)
        except ValueError:
            errors["deadline"] = "deadline must be a valid calendar date."
    if parsed_start is not None and parsed_deadline is not None and parsed_start > parsed_deadline:
        errors["startDate"] = "startDate cannot be after deadline."
    if "startDate" not in errors:
        values["start_date"] = start_date or None
    if "deadline" not in errors:
        values["deadline"] = deadline

    duration = data.get("duration")
    numeric_duration = None
    if not isinstance(duration, bool) and isinstance(duration, (int, float)):
        try:
            numeric_duration = float(duration)
        except OverflowError:
            pass
    if (
        numeric_duration is None
        or not math.isfinite(numeric_duration)
        or not 0.5 <= numeric_duration <= 100
    ):
        errors["duration"] = "duration must be a number from 0.5 to 100 hours."
    else:
        values["duration"] = numeric_duration

    if errors:
        return None, errors
    return values, errors


def _task_id(value: str) -> str | None:
    try:
        return str(UUID(value))
    except (ValueError, AttributeError):
        return None


def _resolve_subject_id(data: dict[str, Any], subject_name: str) -> str | None:
    if "subject_id" in data:
        requested_id = data["subject_id"]
        if requested_id is None:
            return None
        if not isinstance(requested_id, str):
            raise ValueError("subject_id must be a UUID or null.")
        normalized_id = _task_id(requested_id)
        if normalized_id is None:
            raise ValueError("subject_id must be a valid UUID.")
        rows = (
            g.supabase_client.table("subjects")
            .select("id")
            .eq("id", normalized_id)
            .eq("user_id", g.user_id)
            .limit(1)
            .execute()
            .data
        )
        if not rows:
            raise ValueError("subject_id must refer to one of your subjects.")
        return rows[0]["id"]

    rows = (
        g.supabase_client.table("subjects")
        .select("id")
        .eq("name", subject_name)
        .eq("user_id", g.user_id)
        .limit(2)
        .execute()
        .data
    )
    return rows[0]["id"] if len(rows) == 1 else None


def _serialize_task(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "title": row["title"],
        "description": row["description"],
        "subject": row["subject"],
        "subjectId": row.get("subject_id"),
        "type": row["type"],
        "priority": row["priority"],
        "startDate": row.get("start_date"),
        "deadline": row["deadline"],
        "duration": float(row["duration"]),
        "status": row["status"],
        "created_at": row.get("created_at"),
        "updated_at": row.get("updated_at"),
    }


def _find_task(task_id: str) -> dict[str, Any] | None:
    rows = (
        g.supabase_client.table("tasks")
        .select("*")
        .eq("id", task_id)
        .eq("user_id", g.user_id)
        .limit(1)
        .execute()
        .data
    )
    return rows[0] if rows else None


def _task_payload(data: dict[str, Any], values: dict[str, Any]) -> dict[str, Any]:
    subject_id = _resolve_subject_id(data, values["subject"])
    return {
        "user_id": g.user_id,
        "subject_id": subject_id,
        "title": values["title"],
        "description": values["description"],
        "subject": values["subject"],
        "type": values["type"],
        "priority": values["priority"],
        "start_date": values["start_date"],
        "deadline": values["deadline"],
        "duration": values["duration"],
        "status": values["status"],
    }


@tasks_bp.post("")
@authenticated
def create_task() -> tuple[Response, int]:
    data = _request_data()
    if data is None:
        return _error_response("A JSON request body is required.", 400)
    values, errors = _validated_task(data)
    if errors:
        return jsonify({"error": "Invalid task data.", "fields": errors}), 400

    try:
        payload = _task_payload(data, values)
        rows = (
            g.supabase_client.table("tasks")
            .insert(payload)
            .select("*")
            .execute()
            .data
        )
    except ValueError as error:
        return _error_response(str(error), 400)
    except APIError as error:
        return _database_error(error)
    except httpx.HTTPError:
        return _database_unavailable()

    if not rows:
        return _error_response("The database did not return the created task.", 502)
    return jsonify({"task": _serialize_task(rows[0])}), 201


@tasks_bp.get("")
@authenticated
def list_tasks() -> tuple[Response, int]:
    try:
        rows = (
            g.supabase_client.table("tasks")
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
    return jsonify({"tasks": [_serialize_task(row) for row in rows]}), 200


@tasks_bp.get("/<task_id>")
@authenticated
def get_task(task_id: str) -> tuple[Response, int] | Response:
    normalized_id = _task_id(task_id)
    if normalized_id is None:
        return _error_response("The task ID must be a valid UUID.", 400)

    try:
        row = _find_task(normalized_id)
    except APIError as error:
        return _database_error(error)
    except httpx.HTTPError:
        return _database_unavailable()
    if row is None:
        return _error_response("Task not found.", 404)
    return jsonify({"task": _serialize_task(row)}), 200


@tasks_bp.put("/<task_id>")
@authenticated
def update_task(task_id: str) -> tuple[Response, int] | Response:
    normalized_id = _task_id(task_id)
    if normalized_id is None:
        return _error_response("The task ID must be a valid UUID.", 400)
    data = _request_data()
    if data is None:
        return _error_response("A JSON request body is required.", 400)
    values, errors = _validated_task(data)
    if errors:
        return jsonify({"error": "Invalid task data.", "fields": errors}), 400

    try:
        payload = _task_payload(data, values)
        payload.pop("user_id")
        rows = (
            g.supabase_client.table("tasks")
            .update(payload)
            .eq("id", normalized_id)
            .eq("user_id", g.user_id)
            .select("*")
            .execute()
            .data
        )
    except ValueError as error:
        return _error_response(str(error), 400)
    except APIError as error:
        return _database_error(error)
    except httpx.HTTPError:
        return _database_unavailable()
    if not rows:
        return _error_response("Task not found.", 404)
    return jsonify({"task": _serialize_task(rows[0])}), 200


@tasks_bp.delete("/<task_id>")
@authenticated
def delete_task(task_id: str) -> tuple[Response, int] | Response:
    normalized_id = _task_id(task_id)
    if normalized_id is None:
        return _error_response("The task ID must be a valid UUID.", 400)

    try:
        rows = (
            g.supabase_client.table("tasks")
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
        return _error_response("Task not found.", 404)
    return Response(status=204)
