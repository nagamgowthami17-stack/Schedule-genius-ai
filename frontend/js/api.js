/* ---------------------------
   ScheduleGeniusAI API client
   --------------------------- */
(function (global) {
  const TOKEN_KEY = "scheduleGenius_access_token_v1";
  const configuredBaseUrl = global.SCHEDULE_GENIUS_API_BASE_URL || "https://schedule-genius-ai.onrender.com";
  const API_BASE_URL = configuredBaseUrl.replace(/\/+$/, "");
  let expiredEventSent = false;

  class ApiError extends Error {
    constructor(message, status = 0, fields = null) {
      super(message);
      this.name = "ApiError";
      this.status = status;
      this.fields = fields;
    }
  }

  function getSessionStorage() {
    try {
      if (!global.sessionStorage) {
        throw new Error("Session storage is unavailable.");
      }
      return global.sessionStorage;
    } catch (error) {
      throw new ApiError("Secure session storage is unavailable in this browser.");
    }
  }

  function getAccessToken() {
    return getSessionStorage().getItem(TOKEN_KEY);
  }

  function setAccessToken(token) {
    if (typeof token !== "string" || !token.trim()) {
      throw new ApiError("The server did not return a valid access token.");
    }
    getSessionStorage().setItem(TOKEN_KEY, token);
    expiredEventSent = false;
  }

  function clearAccessToken() {
    getSessionStorage().removeItem(TOKEN_KEY);
  }

  function notifySessionExpired() {
    if (expiredEventSent) return;
    expiredEventSent = true;
    try {
      clearAccessToken();
    } catch (error) {
      console.error("Could not clear the expired session token.", error);
    }
    if (typeof global.dispatchEvent === "function" && typeof global.CustomEvent === "function") {
      global.dispatchEvent(new global.CustomEvent("schedule-genius-session-expired"));
    }
  }

  async function request(path, options = {}) {
    const method = options.method || "GET";
    const requiresAuth = options.auth !== false;
    const headers = { Accept: "application/json" };
    const requestOptions = {
      method,
      headers,
      credentials: "omit",
      cache: "no-store",
    };

    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      requestOptions.body = JSON.stringify(options.body);
    }

    if (requiresAuth) {
      const token = getAccessToken();
      if (!token) {
        throw new ApiError("Please log in to continue.", 401);
      }
      headers.Authorization = `Bearer ${token}`;
    }

    let response;
    try {
      response = await global.fetch(`${API_BASE_URL}${path}`, requestOptions);
    } catch (error) {
      if (error instanceof TypeError) {
        throw new ApiError("Unable to reach the ScheduleGeniusAI backend.");
      }
      throw error;
    }

    if (response.status === 204) return null;

    const responseText = await response.text();
    let result = null;
    if (responseText) {
      try {
        result = JSON.parse(responseText);
      } catch (error) {
        if (response.ok) {
          throw new ApiError("The backend returned an invalid response.", 502);
        }
      }
    }

    if (!response.ok) {
      if (requiresAuth && response.status === 401) notifySessionExpired();
      const message =
        result && typeof result.error === "string"
          ? result.error
          : `The request failed with status ${response.status}.`;
      throw new ApiError(message, response.status, result && result.fields);
    }

    return result;
  }

  function encodeId(id) {
    return encodeURIComponent(id);
  }

  global.ScheduleGeniusAPI = Object.freeze({
    baseUrl: API_BASE_URL,
    ApiError,
    hasAccessToken: () => Boolean(getAccessToken()),
    setAccessToken,
    clearAccessToken,
    auth: {
      register: ({ fullName, email, password }) =>
        request("/api/auth/register", {
          method: "POST",
          auth: false,
          body: { full_name: fullName, email, password },
        }),
      login: (credentials) =>
        request("/api/auth/login", {
          method: "POST",
          auth: false,
          body: credentials,
        }),
      me: () => request("/api/auth/me"),
      logout: async () => {
        const result = await request("/api/auth/logout", { method: "POST" });
        clearAccessToken();
        return result;
      },
    },
    subjects: {
      list: () => request("/api/subjects"),
      get: (id) => request(`/api/subjects/${encodeId(id)}`),
      create: (subject) =>
        request("/api/subjects", { method: "POST", body: subject }),
      update: (id, subject) =>
        request(`/api/subjects/${encodeId(id)}`, {
          method: "PUT",
          body: subject,
        }),
      delete: (id) =>
        request(`/api/subjects/${encodeId(id)}`, { method: "DELETE" }),
    },
    tasks: {
      list: () => request("/api/tasks"),
      get: (id) => request(`/api/tasks/${encodeId(id)}`),
      create: (task) => request("/api/tasks", { method: "POST", body: task }),
      update: (id, task) =>
        request(`/api/tasks/${encodeId(id)}`, {
          method: "PUT",
          body: task,
        }),
      delete: (id) =>
        request(`/api/tasks/${encodeId(id)}`, { method: "DELETE" }),
    },
  });
})(window);
