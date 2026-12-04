import { getApp, getApps, initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  type User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";
import type { PsychologistAppointment } from "../types";

export const SCOPES = [
  "https://www.googleapis.com/auth/calendar",
  "https://www.googleapis.com/auth/calendar.acls",
  "https://www.googleapis.com/auth/calendar.acls.readonly",
  "https://www.googleapis.com/auth/calendar.app.created",
  "https://www.googleapis.com/auth/calendar.calendarlist",
  "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
  "https://www.googleapis.com/auth/calendar.calendars",
  "https://www.googleapis.com/auth/calendar.calendars.readonly",
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.events.freebusy",
  "https://www.googleapis.com/auth/calendar.events.owned",
  "https://www.googleapis.com/auth/calendar.events.owned.readonly",
  "https://www.googleapis.com/auth/calendar.events.public.readonly",
  "https://www.googleapis.com/auth/calendar.events.readonly",
  "https://www.googleapis.com/auth/calendar.freebusy",
  "https://www.googleapis.com/auth/calendar.readonly",
  "https://www.googleapis.com/auth/calendar.settings.readonly",
] as const;

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);

const provider = new GoogleAuthProvider();
for (const scope of SCOPES) {
  provider.addScope(scope);
}
provider.setCustomParameters({
  prompt: "select_account",
});

// In-memory only OAuth access token cache (never stored in localStorage/sessionStorage)
let isSigningIn = false;
let cachedAccessToken: string | null = null;

export class GoogleCalendarAuthError extends Error {
  constructor(message = "La sesión de Google Calendar expiró. Vuelve a iniciar sesión.") {
    super(message);
    this.name = "GoogleCalendarAuthError";
  }
}

export function initAuth(
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        onAuthSuccess?.(user, cachedAccessToken);
      } else if (!isSigningIn) {
        cachedAccessToken = null;
        onAuthFailure?.();
      }
    } else {
      cachedAccessToken = null;
      onAuthFailure?.();
    }
  });
}

export async function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("No se obtuvo el token de acceso de Google Calendar.");
    }
    cachedAccessToken = credential.accessToken;
    return { user: result.user, accessToken: cachedAccessToken };
  } finally {
    isSigningIn = false;
  }
}

export async function getAccessToken(): Promise<string | null> {
  return cachedAccessToken;
}

export function clearCachedAccessToken(): void {
  cachedAccessToken = null;
}

export async function logoutGoogleCalendar(): Promise<void> {
  await auth.signOut();
  cachedAccessToken = null;
}

export interface GoogleCalendarListItem {
  id: string;
  summary: string;
  primary?: boolean;
  accessRole?: string;
  backgroundColor?: string;
  timeZone?: string;
}

export interface GoogleCalendarEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  status?: string;
  htmlLink?: string;
  start?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  end?: {
    dateTime?: string;
    date?: string;
    timeZone?: string;
  };
  extendedProperties?: {
    private?: Record<string, string>;
  };
}

export interface CalendarEventWritePayload {
  summary: string;
  description?: string;
  location?: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  durationMinutes?: number;
  timeZone?: string;
  emmaAppointmentId?: string;
  emmaFolio?: string;
}

const CALENDAR_API_BASE = "https://www.googleapis.com/calendar/v3";

async function calendarFetch<T>(
  path: string,
  accessToken: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${CALENDAR_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });

  if (res.status === 401) {
    cachedAccessToken = null;
    throw new GoogleCalendarAuthError();
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const data = (await res.json().catch(() => ({}))) as {
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(
      data?.error?.message || `Error de Google Calendar (${res.status}).`
    );
  }

  return data as T;
}

export async function listCalendars(
  accessToken: string
): Promise<GoogleCalendarListItem[]> {
  const data = await calendarFetch<{ items?: GoogleCalendarListItem[] }>(
    "/users/me/calendarList?minAccessRole=writer",
    accessToken
  );
  const items = Array.isArray(data.items) ? data.items : [];
  return items.sort((a, b) => Number(Boolean(b.primary)) - Number(Boolean(a.primary)));
}

export async function listCalendarEvents(
  accessToken: string,
  calendarId: string,
  timeMinIso: string,
  timeMaxIso: string
): Promise<GoogleCalendarEvent[]> {
  const params = new URLSearchParams({
    singleEvents: "true",
    orderBy: "startTime",
    timeMin: timeMinIso,
    timeMax: timeMaxIso,
    maxResults: "250",
  });
  const data = await calendarFetch<{ items?: GoogleCalendarEvent[] }>(
    `/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`,
    accessToken
  );
  return Array.isArray(data.items) ? data.items : [];
}

function buildLocalDateTimeBounds(
  dateStr: string,
  startTime: string,
  durationMinutes = 50
): { startDateTime: string; endDateTime: string; timeZone: string } {
  const [y, m, d] = dateStr.split("-").map(Number);
  const [hh, mm] = startTime.split(":").map(Number);
  const start = new Date(y, (m || 1) - 1, d || 1, hh || 9, mm || 0, 0);
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);

  const formatWithOffset = (dt: Date) => {
    const pad = (n: number) => String(n).padStart(2, "0");
    const offsetMin = -dt.getTimezoneOffset();
    const sign = offsetMin >= 0 ? "+" : "-";
    const abs = Math.abs(offsetMin);
    const offH = pad(Math.floor(abs / 60));
    const offM = pad(abs % 60);
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(
      dt.getHours()
    )}:${pad(dt.getMinutes())}:00${sign}${offH}:${offM}`;
  };

  const timeZone =
    Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Mexico_City";

  return {
    startDateTime: formatWithOffset(start),
    endDateTime: formatWithOffset(end),
    timeZone,
  };
}

export function buildAppointmentCalendarPayload(
  apt: PsychologistAppointment,
  timeZone?: string
): CalendarEventWritePayload {
  const lines = [
    `Folio EMMA: ${apt.folio}`,
    `No. de control escolar: ${apt.controlNumber}`,
    `Turno: ${apt.shift}`,
    `Semestre: ${apt.gradeSemester}`,
    `Tema principal: ${apt.category}`,
    `¿Habló con alguien antes?: ${apt.hadPriorTalk}`,
    `Estado en EMMA: ${apt.status}`,
  ];
  if (apt.reasonSummary) {
    lines.push(`Notas iniciales: ${apt.reasonSummary}`);
  }
  if (apt.psychologistNote) {
    lines.push(`Nota de psicología: ${apt.psychologistNote}`);
  }

  return {
    summary: `Cita EMMA ${apt.folio} · ${apt.category}`,
    description: lines.join("\n"),
    location: "CBTIS 304 · Orientación Educativa / Psicología Escolar",
    date: apt.date,
    startTime: apt.slot,
    durationMinutes: 50,
    timeZone,
    emmaAppointmentId: apt.id,
    emmaFolio: apt.folio,
  };
}

export async function createCalendarEvent(
  accessToken: string,
  calendarId: string,
  payload: CalendarEventWritePayload
): Promise<GoogleCalendarEvent> {
  const { startDateTime, endDateTime, timeZone } = buildLocalDateTimeBounds(
    payload.date,
    payload.startTime,
    payload.durationMinutes ?? 50
  );

  const body: Record<string, unknown> = {
    summary: payload.summary,
    description: payload.description || undefined,
    location: payload.location || undefined,
    start: {
      dateTime: startDateTime,
      timeZone: payload.timeZone || timeZone,
    },
    end: {
      dateTime: endDateTime,
      timeZone: payload.timeZone || timeZone,
    },
  };

  if (payload.emmaAppointmentId || payload.emmaFolio) {
    body.extendedProperties = {
      private: {
        ...(payload.emmaAppointmentId
          ? { emmaAppointmentId: payload.emmaAppointmentId }
          : {}),
        ...(payload.emmaFolio ? { emmaFolio: payload.emmaFolio } : {}),
      },
    };
  }

  return calendarFetch<GoogleCalendarEvent>(
    `/calendars/${encodeURIComponent(calendarId)}/events`,
    accessToken,
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );
}

export async function updateCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string,
  payload: CalendarEventWritePayload
): Promise<GoogleCalendarEvent> {
  const { startDateTime, endDateTime, timeZone } = buildLocalDateTimeBounds(
    payload.date,
    payload.startTime,
    payload.durationMinutes ?? 50
  );

  const body: Record<string, unknown> = {
    summary: payload.summary,
    description: payload.description ?? "",
    location: payload.location ?? "",
    start: {
      dateTime: startDateTime,
      timeZone: payload.timeZone || timeZone,
    },
    end: {
      dateTime: endDateTime,
      timeZone: payload.timeZone || timeZone,
    },
  };

  if (payload.emmaAppointmentId || payload.emmaFolio) {
    body.extendedProperties = {
      private: {
        ...(payload.emmaAppointmentId
          ? { emmaAppointmentId: payload.emmaAppointmentId }
          : {}),
        ...(payload.emmaFolio ? { emmaFolio: payload.emmaFolio } : {}),
      },
    };
  }

  return calendarFetch<GoogleCalendarEvent>(
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: "PATCH",
      body: JSON.stringify(body),
    }
  );
}

export async function deleteCalendarEvent(
  accessToken: string,
  calendarId: string,
  eventId: string
): Promise<void> {
  await calendarFetch<void>(
    `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    accessToken,
    {
      method: "DELETE",
    }
  );
}

export function getGoogleEventDateKey(event: GoogleCalendarEvent): string | null {
  if (event.start?.date) {
    return event.start.date;
  }
  if (event.start?.dateTime) {
    const parsed = new Date(event.start.dateTime);
    if (!Number.isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, "0");
      const d = String(parsed.getDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }
    return event.start.dateTime.slice(0, 10);
  }
  return null;
}

export function getGoogleEventTimeLabel(event: GoogleCalendarEvent): string {
  if (event.start?.date && !event.start?.dateTime) {
    return "Todo el día";
  }
  if (!event.start?.dateTime) return "Sin horario";
  const startDt = new Date(event.start.dateTime);
  if (Number.isNaN(startDt.getTime())) return event.start.dateTime;
  const startStr = startDt.toLocaleTimeString("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  if (event.end?.dateTime) {
    const endDt = new Date(event.end.dateTime);
    if (!Number.isNaN(endDt.getTime())) {
      const endStr = endDt.toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      return `${startStr} – ${endStr}`;
    }
  }
  return startStr;
}

export function getGoogleEventInputTime(event: GoogleCalendarEvent): string {
  if (!event.start?.dateTime) return "09:00";
  const dt = new Date(event.start.dateTime);
  if (Number.isNaN(dt.getTime())) return "09:00";
  return `${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`;
}
