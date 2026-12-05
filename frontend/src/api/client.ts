const API_BASE = import.meta.env.VITE_API_URL || "";

const SESSION_KEY = "parkiq_session_id";
const TOKEN_KEY = "parkiq_jwt_token";

export function getSessionId(): string {
  let sid = sessionStorage.getItem(SESSION_KEY);
  if (!sid) {
    sid = `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(SESSION_KEY, sid);
  }
  return sid;
}

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (typeof errBody.detail === "string") {
        detail = errBody.detail;
      } else if (Array.isArray(errBody.detail) && errBody.detail[0]?.msg) {
        detail = errBody.detail[0].msg;
      }
    } catch {
      // ignore json parse failure
    }
    throw new ApiError(detail, res.status);
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export type TrackableEventName =
  | "search_initiated"
  | "parking_location_viewed"
  | "booking_initiated"
  | "booking_completed"
  | "payment_completed"
  | "booking_cancelled"
  | "repeat_booking";

export function trackEvent(
  eventName: TrackableEventName,
  payload: {
    facility_id?: number;
    booking_id?: number;
    properties?: Record<string, unknown>;
  } = {}
) {
  // Fire-and-forget live product analytics telemetry into PostgreSQL
  apiRequest("/api/analytics/events", {
    method: "POST",
    body: JSON.stringify({
      event_name: eventName,
      session_id: getSessionId(),
      facility_id: payload.facility_id ?? null,
      booking_id: payload.booking_id ?? null,
      properties: payload.properties ?? {},
    }),
  }).catch(() => {
    // Non-blocking analytics failure should never interrupt user flow
  });
}

export function formatINR(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}
