import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  ArrowLeft,
  Bell,
  Calendar as CalendarIcon,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  KeyRound,
  List,
  Lock,
  LogOut,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import type { PsychologistAppointment } from "../types";
import { extractErrorMessage, fetchJson } from "../utils/api";
import { GoogleSignInButton } from "./GoogleSignInButton";
import {
  buildAppointmentCalendarPayload,
  clearCachedAccessToken,
  createCalendarEvent,
  deleteCalendarEvent,
  getGoogleEventDateKey,
  getGoogleEventInputTime,
  getGoogleEventTimeLabel,
  GoogleCalendarAuthError,
  googleSignIn,
  initAuth,
  listCalendarEvents,
  listCalendars,
  logoutGoogleCalendar,
  updateCalendarEvent,
  type CalendarEventWritePayload,
  type GoogleCalendarEvent,
  type GoogleCalendarListItem,
} from "../services/googleCalendar";

interface AdminPsychologistPortalProps {
  onBack: () => void;
  adminToken: string | null;
  isAdminAuthenticated: boolean;
  onAdminAuthSuccess: (token: string | null) => void;
  onAdminLogout: () => void;
}

const MONTH_NAMES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const WEEKDAY_LABELS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatReadableDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  return `${day} de ${MONTH_NAMES[monthIdx] ?? ""} de ${year}`;
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

type PendingCalendarMutation =
  | {
      kind: "create";
      title: string;
      descriptionText: string;
      confirmLabel: string;
      payload: CalendarEventWritePayload;
    }
  | {
      kind: "update";
      title: string;
      descriptionText: string;
      confirmLabel: string;
      eventId: string;
      payload: CalendarEventWritePayload;
    }
  | {
      kind: "delete";
      title: string;
      descriptionText: string;
      confirmLabel: string;
      eventId: string;
      eventSummary: string;
      eventDateTimeLabel: string;
    };

interface EventDraftForm {
  mode: "create" | "edit";
  eventId?: string;
  summary: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  location: string;
  description: string;
}

export function AdminPsychologistPortal({
  onBack,
  adminToken,
  isAdminAuthenticated,
  onAdminAuthSuccess,
  onAdminLogout,
}: AdminPsychologistPortalProps) {
  const [psychStatus, setPsychStatus] = useState<{
    envConfigured: boolean;
    claimed: boolean;
  } | null>(null);
  const [checkingSession, setCheckingSession] = useState(!isAdminAuthenticated);
  const [passcodeInput, setPasscodeInput] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [appointments, setAppointments] = useState<PsychologistAppointment[]>([]);
  const [viewMode, setViewMode] = useState<"calendar" | "list">("calendar");
  const [shiftFilter, setShiftFilter] = useState<"Todos" | "Matutino" | "Vespertino">("Todos");
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const knownIdsRef = useRef<Set<string>>(new Set());

  const todayStr = getTodayDateString();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [calendarMonth, setCalendarMonth] = useState<{ year: number; month: number }>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [statusDraft, setStatusDraft] =
    useState<PsychologistAppointment["status"]>("Confirmada");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Google Calendar state (token stored in memory only via service + React state)
  const [gcalNeedsAuth, setGcalNeedsAuth] = useState(true);
  const [gcalToken, setGcalToken] = useState<string | null>(null);
  const [gcalUser, setGcalUser] = useState<User | null>(null);
  const [gcalLoggingIn, setGcalLoggingIn] = useState(false);
  const [gcalLoading, setGcalLoading] = useState(false);
  const [gcalError, setGcalError] = useState<string | null>(null);
  const [gcalSuccessMsg, setGcalSuccessMsg] = useState<string | null>(null);
  const [calendars, setCalendars] = useState<GoogleCalendarListItem[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState<string>("primary");
  const [gcalEvents, setGcalEvents] = useState<GoogleCalendarEvent[]>([]);

  // Draft form + mandatory confirmation modal for mutating/destructive Google Calendar ops
  const [eventDraft, setEventDraft] = useState<EventDraftForm | null>(null);
  const [pendingMutation, setPendingMutation] = useState<PendingCalendarMutation | null>(null);
  const [mutationRunning, setMutationRunning] = useState(false);

  const fetchAppointments = useCallback(
    async (token: string | null, notifyIfNew = false): Promise<boolean> => {
      try {
        const headers: Record<string, string> = {};
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        const { ok, status, data } = await fetchJson<{ appointments: PsychologistAppointment[] }>(
          "/api/psychologist/appointments",
          {
            credentials: "include",
            headers,
          }
        );
        if (!ok) {
          if (status === 401 || status === 403) {
            onAdminLogout();
            setAppointments([]);
          }
          return false;
        }
        if (notifyIfNew && knownIdsRef.current.size > 0) {
          const newOnes = data.appointments.filter((a) => !knownIdsRef.current.has(a.id));
          if (
            newOnes.length > 0 &&
            typeof Notification !== "undefined" &&
            Notification.permission === "granted"
          ) {
            new Notification("Nueva cita reservada en EMMA", {
              body: `${newOnes[0].folio} · ${newOnes[0].date} ${newOnes[0].slot}`,
            });
          }
        }
        knownIdsRef.current = new Set(data.appointments.map((a) => a.id));
        setAppointments(data.appointments);
        return true;
      } catch {
        return false;
      }
    },
    [onAdminLogout]
  );

  useEffect(() => {
    let active = true;

    async function bootstrapPortal() {
      const statusPromise = fetchJson<{ envConfigured: boolean; claimed: boolean }>(
        "/api/psychologist/status"
      )
        .then(({ ok, data }) => {
          if (active) {
            setPsychStatus(ok ? data : { envConfigured: false, claimed: false });
          }
        })
        .catch(() => {
          if (active) {
            setPsychStatus({ envConfigured: false, claimed: false });
          }
        });

      const sessionOk = await fetchAppointments(adminToken);
      if (!active) return;

      if (sessionOk && !isAdminAuthenticated) {
        onAdminAuthSuccess(adminToken);
      }
      setCheckingSession(false);
      await statusPromise;
    }

    void bootstrapPortal();
    return () => {
      active = false;
    };
  }, [adminToken, fetchAppointments, isAdminAuthenticated, onAdminAuthSuccess]);
  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGcalUser(user);
        setGcalToken(token);
        setGcalNeedsAuth(false);
      },
      () => {
        setGcalUser(null);
        setGcalToken(null);
        setGcalNeedsAuth(true);
        setCalendars([]);
        setGcalEvents([]);
      }
    );
    return () => unsubscribe();
  }, []);
  const loadGoogleCalendars = useCallback(async (token: string) => {
    try {
      const items = await listCalendars(token);
      setCalendars(items);
      if (items.length > 0) {
        const primary = items.find((c) => c.primary) ?? items[0];
        setSelectedCalendarId((prev) =>
          prev && items.some((c) => c.id === prev) ? prev : primary.id
        );
      }
    } catch (err) {
      if (err instanceof GoogleCalendarAuthError) {
        clearCachedAccessToken();
        setGcalToken(null);
        setGcalNeedsAuth(true);
      }
      setGcalError(
        err instanceof Error ? err.message : "No se pudieron obtener tus calendarios."
      );
    }
  }, []);

  const loadGoogleEvents = useCallback(
    async (token: string, calendarId: string, year: number, month: number) => {
      setGcalLoading(true);
      setGcalError(null);
      try {
        // Fetch full visible month plus 1-day buffer on each side for timezone safety
        const start = new Date(year, month, 0, 0, 0, 0);
        const end = new Date(year, month + 1, 2, 23, 59, 59);
        const events = await listCalendarEvents(
          token,
          calendarId,
          start.toISOString(),
          end.toISOString()
        );
        setGcalEvents(events);
      } catch (err) {
        if (err instanceof GoogleCalendarAuthError) {
          clearCachedAccessToken();
          setGcalToken(null);
          setGcalNeedsAuth(true);
        }
        setGcalError(
          err instanceof Error
            ? err.message
            : "No fue posible cargar los eventos de Google Calendar."
        );
      } finally {
        setGcalLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!isAdminAuthenticated || !gcalToken) return;
    void loadGoogleCalendars(gcalToken);
  }, [isAdminAuthenticated, gcalToken, loadGoogleCalendars]);

  useEffect(() => {
    if (!isAdminAuthenticated || !gcalToken || !selectedCalendarId) return;
    void loadGoogleEvents(
      gcalToken,
      selectedCalendarId,
      calendarMonth.year,
      calendarMonth.month
    );
  }, [
    isAdminAuthenticated,
    gcalToken,
    selectedCalendarId,
    calendarMonth.year,
    calendarMonth.month,
    loadGoogleEvents,
  ]);

  // Poll for new appointments when notifications are active
  useEffect(() => {
    if (!isAdminAuthenticated || !notificationsEnabled) return;
    const timer = window.setInterval(() => {
      void fetchAppointments(adminToken, true);
    }, 20000);
    return () => window.clearInterval(timer);
  }, [isAdminAuthenticated, adminToken, notificationsEnabled, fetchAppointments]);

  async function handleEnableNotifications() {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {
        // Ignore permission denial in embedded preview
      }
    }
    setNotificationsEnabled(true);
  }

  async function handleGoogleLogin() {
    setGcalError(null);
    setGcalSuccessMsg(null);
    setGcalLoggingIn(true);
    try {
      const { user, accessToken } = await googleSignIn();
      setGcalUser(user);
      setGcalToken(accessToken);
      setGcalNeedsAuth(false);
    } catch (err) {
      setGcalError(
        err instanceof Error
          ? err.message
          : "No se pudo completar el inicio de sesión con Google."
      );
      setGcalNeedsAuth(true);
    } finally {
      setGcalLoggingIn(false);
    }
  }

  async function handleGoogleLogout() {
    setGcalError(null);
    setGcalSuccessMsg(null);
    await logoutGoogleCalendar();
    setGcalUser(null);
    setGcalToken(null);
    setGcalNeedsAuth(true);
    setCalendars([]);
    setGcalEvents([]);
  }

  async function handlePsychAuth(e: React.FormEvent, mode: "claim" | "login") {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const endpoint =
        mode === "claim" ? "/api/psychologist/claim" : "/api/psychologist/login";
      const { ok, data } = await fetchJson<{ token?: string; error?: unknown }>(endpoint, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
        },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      if (!ok || !data.token) {
        throw new Error(extractErrorMessage(data.error, "No fue posible iniciar sesión."));
      }
      onAdminAuthSuccess(data.token);
      setPasscodeInput("");
      if (mode === "claim") {
        setPsychStatus({ envConfigured: false, claimed: true });
      }
      await fetchAppointments(data.token);
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : "Error de acceso.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function handlePsychLogout() {
    try {
      await fetchJson("/api/psychologist/logout", {
        method: "POST",
        credentials: "include",
        headers: {
          "X-Requested-With": "XMLHttpRequest",
        },
      });
    } catch {
      // Clear local session state even if network request fails
    } finally {
      knownIdsRef.current = new Set();
      setAppointments([]);
      onAdminLogout();
    }
  }

  async function handleUpdateAppointment(id: string) {
    if (!isAdminAuthenticated) return;
    setActionError(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
      };
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const { ok, data } = await fetchJson<{ error?: unknown }>(
        `/api/psychologist/appointments/${id}`,
        {
          method: "PATCH",
          credentials: "include",
          headers,
          body: JSON.stringify({
            status: statusDraft,
            psychologistNote: noteDraft,
          }),
        }
      );
      if (ok) {
        setEditingNoteId(null);
        await fetchAppointments(adminToken);
      } else {
        setActionError(extractErrorMessage(data.error, "No se pudo actualizar la cita."));
      }
    } catch {
      setActionError("Error de conexión al actualizar la cita.");
    }
  }

  async function handleDeleteAppointment(id: string) {
    if (!isAdminAuthenticated) return;
    setActionError(null);
    setDeletingId(id);
    try {
      const headers: Record<string, string> = {
        "X-Requested-With": "XMLHttpRequest",
      };
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const { ok, data } = await fetchJson<{ error?: unknown }>(
        `/api/psychologist/appointments/${id}`,
        {
          method: "DELETE",
          credentials: "include",
          headers,
        }
      );
      if (ok) {
        setConfirmDeleteId(null);
        if (editingNoteId === id) {
          setEditingNoteId(null);
        }
        await fetchAppointments(adminToken);
      } else {
        setActionError(extractErrorMessage(data.error, "No se pudo borrar la cita."));
      }
    } catch {
      setActionError("Error de conexión al borrar la cita.");
    } finally {
      setDeletingId(null);
    }
  }

  const selectedCalendarObj = useMemo(
    () => calendars.find((c) => c.id === selectedCalendarId),
    [calendars, selectedCalendarId]
  );

  const selectedCalendarName = selectedCalendarObj?.summary || "Calendario principal";

  // Map synced Google Calendar events by EMMA appointment ID / folio
  const syncedEventByAppointmentId = useMemo(() => {
    const map = new Map<string, GoogleCalendarEvent>();
    for (const ev of gcalEvents) {
      const emmaId = ev.extendedProperties?.private?.emmaAppointmentId;
      if (emmaId) {
        map.set(emmaId, ev);
      }
    }
    return map;
  }, [gcalEvents]);

  const gcalEventsByDate = useMemo(() => {
    const map = new Map<string, GoogleCalendarEvent[]>();
    for (const ev of gcalEvents) {
      const dateKey = getGoogleEventDateKey(ev);
      if (!dateKey) continue;
      const list = map.get(dateKey) ?? [];
      list.push(ev);
      map.set(dateKey, list);
    }
    return map;
  }, [gcalEvents]);

  function requestSyncAppointmentToGoogle(apt: PsychologistAppointment) {
    if (!gcalToken) {
      setGcalNeedsAuth(true);
      setGcalError("Conecta tu cuenta de Google para sincronizar citas.");
      return;
    }
    const existing = syncedEventByAppointmentId.get(apt.id);
    const payload = buildAppointmentCalendarPayload(apt, selectedCalendarObj?.timeZone);
    setGcalError(null);
    setGcalSuccessMsg(null);

    if (existing) {
      setPendingMutation({
        kind: "update",
        title: "¿Actualizar evento en Google Calendar?",
        descriptionText: `Se actualizará el evento existente para la cita ${apt.folio} (${apt.date} a las ${apt.slot}) en "${selectedCalendarName}".`,
        confirmLabel: "Confirmar actualización",
        eventId: existing.id,
        payload,
      });
    } else {
      setPendingMutation({
        kind: "create",
        title: "¿Agregar cita a Google Calendar?",
        descriptionText: `Se creará un evento en "${selectedCalendarName}" para la cita ${apt.folio} (${apt.category}) el ${formatReadableDate(
          apt.date
        )} a las ${apt.slot}.`,
        confirmLabel: "Confirmar y agregar",
        payload,
      });
    }
  }

  function openCreateEventDraft(defaultDate: string) {
    setGcalError(null);
    setGcalSuccessMsg(null);
    setEventDraft({
      mode: "create",
      summary: "",
      date: defaultDate,
      startTime: "09:00",
      durationMinutes: 50,
      location: "CBTIS 304 · Orientación Educativa",
      description: "",
    });
  }

  function openEditEventDraft(ev: GoogleCalendarEvent) {
    const dateKey = getGoogleEventDateKey(ev) ?? selectedDate;
    const startTime = getGoogleEventInputTime(ev);
    let duration = 50;
    if (ev.start?.dateTime && ev.end?.dateTime) {
      const diff = Math.round(
        (new Date(ev.end.dateTime).getTime() - new Date(ev.start.dateTime).getTime()) /
          60000
      );
      if (diff >= 15 && diff <= 480) {
        duration = diff;
      }
    }
    setGcalError(null);
    setGcalSuccessMsg(null);
    setEventDraft({
      mode: "edit",
      eventId: ev.id,
      summary: ev.summary || "",
      date: dateKey,
      startTime,
      durationMinutes: duration,
      location: ev.location || "",
      description: ev.description || "",
    });
  }

  function handleDraftProceedToConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!eventDraft || !eventDraft.summary.trim()) {
      setGcalError("Escribe un título para el evento de Google Calendar.");
      return;
    }

    const payload: CalendarEventWritePayload = {
      summary: eventDraft.summary.trim(),
      date: eventDraft.date,
      startTime: eventDraft.startTime,
      durationMinutes: eventDraft.durationMinutes,
      location: eventDraft.location.trim() || undefined,
      description: eventDraft.description.trim() || undefined,
      timeZone: selectedCalendarObj?.timeZone,
    };

    if (eventDraft.mode === "edit" && eventDraft.eventId) {
      setPendingMutation({
        kind: "update",
        title: "¿Guardar cambios en Google Calendar?",
        descriptionText: `Se modificará el evento "${payload.summary}" en "${selectedCalendarName}" (${formatReadableDate(
          payload.date
        )} · ${payload.startTime}).`,
        confirmLabel: "Confirmar cambios",
        eventId: eventDraft.eventId,
        payload,
      });
    } else {
      setPendingMutation({
        kind: "create",
        title: "¿Crear nuevo evento en Google Calendar?",
        descriptionText: `Se agregará "${payload.summary}" en "${selectedCalendarName}" el ${formatReadableDate(
          payload.date
        )} a las ${payload.startTime}.`,
        confirmLabel: "Confirmar creación",
        payload,
      });
    }
    setEventDraft(null);
  }

  function requestDeleteGoogleEvent(ev: GoogleCalendarEvent) {
    setGcalError(null);
    setGcalSuccessMsg(null);
    setPendingMutation({
      kind: "delete",
      title: "¿Eliminar evento de Google Calendar?",
      descriptionText: `Esta acción eliminará permanentemente el evento de "${selectedCalendarName}".`,
      confirmLabel: "Sí, eliminar de Google Calendar",
      eventId: ev.id,
      eventSummary: ev.summary || "(Sin título)",
      eventDateTimeLabel: `${getGoogleEventDateKey(ev) ?? selectedDate} · ${getGoogleEventTimeLabel(
        ev
      )}`,
    });
  }

  async function executePendingMutation() {
    if (!pendingMutation || !gcalToken) return;
    setMutationRunning(true);
    setGcalError(null);
    setGcalSuccessMsg(null);

    try {
      if (pendingMutation.kind === "create") {
        await createCalendarEvent(gcalToken, selectedCalendarId, pendingMutation.payload);
        setGcalSuccessMsg(
          `Evento "${pendingMutation.payload.summary}" agregado a Google Calendar.`
        );
      } else if (pendingMutation.kind === "update") {
        await updateCalendarEvent(
          gcalToken,
          selectedCalendarId,
          pendingMutation.eventId,
          pendingMutation.payload
        );
        setGcalSuccessMsg(
          `Evento "${pendingMutation.payload.summary}" actualizado en Google Calendar.`
        );
      } else if (pendingMutation.kind === "delete") {
        await deleteCalendarEvent(gcalToken, selectedCalendarId, pendingMutation.eventId);
        setGcalSuccessMsg(
          `Evento "${pendingMutation.eventSummary}" eliminado de Google Calendar.`
        );
      }

      setPendingMutation(null);
      await loadGoogleEvents(
        gcalToken,
        selectedCalendarId,
        calendarMonth.year,
        calendarMonth.month
      );
    } catch (err) {
      if (err instanceof GoogleCalendarAuthError) {
        clearCachedAccessToken();
        setGcalToken(null);
        setGcalNeedsAuth(true);
        setPendingMutation(null);
      }
      setGcalError(
        err instanceof Error
          ? err.message
          : "No se pudo completar la operación en Google Calendar."
      );
    } finally {
      setMutationRunning(false);
    }
  }

  const filteredAppointments = useMemo(() => {
    if (shiftFilter === "Todos") return appointments;
    return appointments.filter((a) => a.shift === shiftFilter);
  }, [appointments, shiftFilter]);

  const appointmentsByDate = useMemo(() => {
    const map = new Map<string, PsychologistAppointment[]>();
    for (const apt of filteredAppointments) {
      const list = map.get(apt.date) ?? [];
      list.push(apt);
      map.set(apt.date, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.slot.localeCompare(b.slot));
    }
    return map;
  }, [filteredAppointments]);

  const bookedDatesSorted = useMemo(() => {
    return Array.from(appointmentsByDate.keys()).sort();
  }, [appointmentsByDate]);

  const selectedDayAppointments = useMemo(() => {
    return appointmentsByDate.get(selectedDate) ?? [];
  }, [appointmentsByDate, selectedDate]);

  const selectedDayGoogleEvents = useMemo(() => {
    return gcalEventsByDate.get(selectedDate) ?? [];
  }, [gcalEventsByDate, selectedDate]);

  const calendarCells = useMemo(() => {
    const { year, month } = calendarMonth;
    const firstDayJs = new Date(year, month, 1).getDay();
    const leadingEmpty = (firstDayJs + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ day: number | null; isoDate: string | null }> = [];
    for (let i = 0; i < leadingEmpty; i++) {
      cells.push({ day: null, isoDate: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, isoDate: toIsoDate(year, month, d) });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: null, isoDate: null });
    }
    return cells;
  }, [calendarMonth]);

  function changeMonth(delta: number) {
    setCalendarMonth((prev) => {
      const d = new Date(prev.year, prev.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });
  }

  function jumpToDate(isoDate: string) {
    setSelectedDate(isoDate);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (match) {
      setCalendarMonth({
        year: Number(match[1]),
        month: Number(match[2]) - 1,
      });
    }
  }

  function renderAppointmentCard(apt: PsychologistAppointment) {
    const syncedEvent = syncedEventByAppointmentId.get(apt.id);

    return (
      <div key={apt.id} className="rounded-2xl border border-[#C6DCF5] bg-white p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#3B587A]">
              <span className="font-mono text-sm font-extrabold text-[#163F7A]">{apt.folio}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-bold text-[#0B1F3A]">
                No. Control: {apt.controlNumber}
              </span>
              <span aria-hidden="true">·</span>
              <span>{apt.gradeSemester}</span>
            </div>

            <p className="text-sm font-bold text-[#0B1F3A]">{apt.category}</p>
            {apt.reasonSummary && (
              <p className="text-sm leading-relaxed text-[#132A4A]">{apt.reasonSummary}</p>
            )}

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#132A4A] tabular-nums">
              <span>
                <strong>Día y hora:</strong> {apt.date} · {apt.slot} ({apt.shift})
              </span>
              <span>
                <strong>¿Habló antes?:</strong> {apt.hadPriorTalk}
              </span>
            </div>
          </div>

          <div className="flex flex-col items-end gap-2">
            <span className="inline-flex items-center gap-1 rounded-xl bg-[#EFF6FF] px-2.5 py-1 text-xs font-bold text-[#0B1F3A]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#163F7A]" aria-hidden="true" />
              {apt.status}
            </span>

            {syncedEvent && (
              <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                En Google Calendar
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                setEditingNoteId(apt.id);
                setConfirmDeleteId(null);
                setNoteDraft(apt.psychologistNote);
                setStatusDraft(apt.status);
              }}
              className="min-h-[36px] rounded-xl border border-[#9DB7DF] bg-[#EFF6FF] px-3 py-1.5 text-xs font-bold text-[#163F7A] hover:bg-[#DCE9FA]"
            >
              Gestionar cita
            </button>

            {!gcalNeedsAuth && gcalToken && (
              <button
                type="button"
                onClick={() => requestSyncAppointmentToGoogle(apt)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#5996FF]/50 bg-[#EFF6FF] px-3 py-1.5 text-xs font-bold text-[#163F7A] hover:bg-[#DCE9FA]"
              >
                <CalendarPlus className="h-3.5 w-3.5 text-[#5996FF]" aria-hidden="true" />
                <span>
                  {syncedEvent ? "Actualizar en Google Calendar" : "Agregar a Google Calendar"}
                </span>
              </button>
            )}

            {apt.status === "Atendida" && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteId(apt.id);
                  setEditingNoteId(null);
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Borrar cita</span>
              </button>
            )}
          </div>
        </div>

        {confirmDeleteId === apt.id && apt.status === "Atendida" && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
            <span className="font-bold">
              ¿Eliminar permanentemente esta cita atendida ({apt.folio})?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                disabled={deletingId === apt.id}
                className="min-h-[34px] rounded-xl border border-[#C6DCF5] bg-white px-3 py-1 text-xs font-bold text-[#0B1F3A]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleDeleteAppointment(apt.id)}
                disabled={deletingId === apt.id}
                className="min-h-[34px] rounded-xl bg-red-700 px-3 py-1 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-50"
              >
                {deletingId === apt.id ? "Borrando..." : "Sí, borrar"}
              </button>
            </div>
          </div>
        )}

        {apt.psychologistNote && editingNoteId !== apt.id && (
          <div className="mt-3 rounded-xl bg-[#EFF6FF] px-3.5 py-2 text-xs text-[#0B1F3A]">
            <span className="font-bold text-[#163F7A]">Nota guardada: </span>
            {apt.psychologistNote}
          </div>
        )}

        {editingNoteId === apt.id && (
          <div className="mt-4 space-y-3 rounded-2xl border border-[#C6DCF5] bg-[#EFF6FF] p-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-bold text-[#0B1F3A]">Estado</label>
                <select
                  value={statusDraft}
                  onChange={(e) =>
                    setStatusDraft(e.target.value as PsychologistAppointment["status"])
                  }
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[#9DB7DF] bg-white px-2.5 text-xs text-[#0B1F3A]"
                >
                  <option value="Pendiente">Pendiente</option>
                  <option value="Confirmada">Confirmada</option>
                  <option value="Reprogramada">Reprogramada</option>
                  <option value="Atendida">Atendida</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold text-[#0B1F3A]">
                  Nota para el estudiante
                </label>
                <input
                  type="text"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Ej. Preséntate en Orientación Educativa Planta Baja"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[#9DB7DF] bg-white px-3 text-xs text-[#0B1F3A]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingNoteId(null)}
                className="min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-bold text-[#3B587A]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => handleUpdateAppointment(apt.id)}
                className="min-h-[36px] rounded-xl bg-[#163F7A] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#0F2D59]"
              >
                Guardar cambios
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-bold text-[#0B1F3A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Inicio</span>
        </button>

        <h1 className="mt-3 font-display text-2xl font-extrabold text-[#0B1F3A] sm:text-3xl">
          Administradores
        </h1>
      </div>

      <div className="rounded-3xl bg-[#EFF6FF] p-5 shadow-sm sm:p-7">
        {!isAdminAuthenticated ? (
          checkingSession ? (
            <div className="mx-auto max-w-md py-10 text-center">
              <p className="font-display text-sm font-bold text-[#163F7A]">
                Verificando sesión guardada...
              </p>
            </div>
          ) : (
            <div className="mx-auto max-w-md py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#163F7A] text-white">
                  <Lock className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-extrabold text-[#0B1F3A]">
                    Calendario privado de la psicóloga
                  </h2>
                  <p className="text-xs text-[#132A4A]">
                    Solo visible con el número de acceso autorizado
                  </p>
                </div>
              </div>

              {psychStatus && !psychStatus.envConfigured && !psychStatus.claimed ? (
                <form
                  onSubmit={(e) => handlePsychAuth(e, "claim")}
                  className="mt-5 space-y-4"
                >
                  <p className="text-sm leading-relaxed text-[#132A4A]">
                    Configura por primera vez el número o código privado de acceso para que solo la
                    psicóloga escolar pueda ver qué día han reservado cita los alumnos.
                  </p>
                  <div>
                    <label htmlFor="admin-claim" className="block text-xs font-bold text-[#0B1F3A]">
                      Nuevo número o código de acceso (mínimo 6 caracteres)
                    </label>
                    <input
                      id="admin-claim"
                      type="password"
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      placeholder="Define tu código privado"
                      className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 text-sm text-[#0B1F3A] focus:border-[#163F7A] focus:outline-none"
                    />
                  </div>
                  {authError && (
                    <p role="alert" className="text-xs font-bold text-red-700">
                      {authError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="min-h-[46px] w-full rounded-2xl bg-[#163F7A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0F2D59] disabled:opacity-50"
                  >
                    {authLoading ? "Guardando..." : "Guardar acceso y abrir calendario"}
                  </button>
                </form>
              ) : (
                <form
                  onSubmit={(e) => handlePsychAuth(e, "login")}
                  className="mt-5 space-y-4"
                >
                  <p className="text-sm leading-relaxed text-[#132A4A]">
                    Ingresa tu número o código de acceso para consultar las citas reservadas. Una
                    vez que entres, no volverá a pedirlo hasta que cierres sesión.
                  </p>
                  <div>
                    <label htmlFor="admin-login" className="block text-xs font-bold text-[#0B1F3A]">
                      Número o código de acceso
                    </label>
                    <div className="relative mt-1.5">
                      <KeyRound
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#3B587A]"
                        aria-hidden="true"
                      />
                      <input
                        id="admin-login"
                        type="password"
                        value={passcodeInput}
                        onChange={(e) => setPasscodeInput(e.target.value)}
                        placeholder="Ingresa tu código de acceso"
                        className="min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white pl-10 pr-3.5 text-sm text-[#0B1F3A] focus:border-[#163F7A] focus:outline-none"
                      />
                    </div>
                  </div>
                  {authError && (
                    <p role="alert" className="text-xs font-bold text-red-700">
                      {authError}
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="min-h-[46px] w-full rounded-2xl bg-[#163F7A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0F2D59] disabled:opacity-50"
                  >
                    {authLoading ? "Verificando..." : "Entrar al calendario"}
                  </button>
                </form>
              )}
            </div>
          )
        ) : (
          <div className="space-y-5">
            {/* Top Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-lg font-extrabold text-[#0B1F3A]">
                Citas reservadas ({appointments.length})
              </h2>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePsychLogout}
                  className="min-h-[40px] rounded-2xl border-[1.5px] border-[#0B1F3A] bg-white px-4 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-[#DCE9FA]"
                >
                  Cerrar sesión
                </button>

                <button
                  type="button"
                  onClick={handleEnableNotifications}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-[#163F7A] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#0F2D59]"
                >
                  <Bell className="h-3.5 w-3.5 text-[#FACC15]" aria-hidden="true" />
                  <span>Activar notificaciones</span>
                </button>
              </div>
            </div>

            {notificationsEnabled && (
              <p className="text-xs font-medium text-[#132A4A]">
                Notificaciones activadas: te avisaré de citas nuevas mientras esta página esté
                abierta.
              </p>
            )}

            {/* Google Calendar Integration Card */}
            <div className="rounded-2xl border border-[#C6DCF5] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#5996FF]/15 text-[#163F7A]">
                    <CalendarIcon className="h-4.5 w-4.5 text-[#5996FF]" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-[#0B1F3A]">
                      Google Calendar
                    </h3>
                    <p className="text-xs text-[#3B587A]">
                      {gcalNeedsAuth || !gcalToken
                        ? "Conecta tu cuenta de Google para ver tus eventos y sincronizar citas."
                        : `Conectado como ${gcalUser?.email || gcalUser?.displayName || "psicóloga"}`}
                    </p>
                  </div>
                </div>

                {gcalNeedsAuth || !gcalToken ? (
                  <GoogleSignInButton loading={gcalLoggingIn} onClick={handleGoogleLogin} />
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {calendars.length > 0 && (
                      <select
                        aria-label="Calendario de Google"
                        value={selectedCalendarId}
                        onChange={(e) => setSelectedCalendarId(e.target.value)}
                        className="min-h-[38px] max-w-[220px] rounded-xl border border-[#9DB7DF] bg-[#EFF6FF] px-3 text-xs font-bold text-[#0B1F3A]"
                      >
                        {calendars.map((cal) => (
                          <option key={cal.id} value={cal.id}>
                            {cal.summary}
                            {cal.primary ? " (Principal)" : ""}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      onClick={() => openCreateEventDraft(selectedDate)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#5996FF] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#3E7DF0]"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Nuevo evento</span>
                    </button>

                    <button
                      type="button"
                      disabled={gcalLoading}
                      onClick={() =>
                        gcalToken &&
                        loadGoogleEvents(
                          gcalToken,
                          selectedCalendarId,
                          calendarMonth.year,
                          calendarMonth.month
                        )
                      }
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#9DB7DF] bg-white px-3 py-1.5 text-xs font-bold text-[#163F7A] hover:bg-[#EFF6FF] disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 ${gcalLoading ? "animate-spin" : ""}`}
                        aria-hidden="true"
                      />
                      <span>Actualizar</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleGoogleLogout}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#C6DCF5] bg-white px-3 py-1.5 text-xs font-bold text-[#3B587A] hover:bg-[#EFF6FF]"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Desconectar</span>
                    </button>
                  </div>
                )}
              </div>

              {gcalError && (
                <p
                  role="alert"
                  className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-800"
                >
                  {gcalError}
                </p>
              )}

              {gcalSuccessMsg && (
                <p
                  role="status"
                  className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800"
                >
                  {gcalSuccessMsg}
                </p>
              )}
            </div>

            {/* Calendar / List Switch & Shift Filter */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DCE9FA] pt-4">
              <div className="inline-flex rounded-2xl bg-white p-1">
                <button
                  type="button"
                  onClick={() => setViewMode("calendar")}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                    viewMode === "calendar" ? "bg-[#163F7A] text-white" : "text-[#0B1F3A]"
                  }`}
                >
                  <CalendarIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Calendario</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors ${
                    viewMode === "list" ? "bg-[#163F7A] text-white" : "text-[#0B1F3A]"
                  }`}
                >
                  <List className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Todas las citas</span>
                </button>
              </div>

              <select
                aria-label="Filtrar por turno"
                value={shiftFilter}
                onChange={(e) =>
                  setShiftFilter(e.target.value as "Todos" | "Matutino" | "Vespertino")
                }
                className="min-h-[38px] rounded-xl border border-[#9DB7DF] bg-white px-3 text-xs font-bold text-[#0B1F3A]"
              >
                <option value="Todos">Ambos turnos</option>
                <option value="Matutino">Matutino</option>
                <option value="Vespertino">Vespertino</option>
              </select>
            </div>

            {actionError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-900"
              >
                {actionError}
              </div>
            )}

            {viewMode === "calendar" ? (
              <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                {/* Monthly Calendar */}
                <div className="space-y-4 lg:col-span-6">
                  <div className="rounded-2xl border border-[#C6DCF5] bg-white p-4">
                    <div className="flex items-center justify-between gap-2 pb-3">
                      <h3 className="font-display text-base font-extrabold text-[#0B1F3A]">
                        {MONTH_NAMES[calendarMonth.month]} {calendarMonth.year}
                      </h3>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => changeMonth(-1)}
                          aria-label="Mes anterior"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6DCF5] bg-[#EFF6FF] text-[#0B1F3A]"
                        >
                          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => jumpToDate(todayStr)}
                          className="min-h-[32px] rounded-lg border border-[#C6DCF5] bg-[#EFF6FF] px-2.5 text-xs font-bold text-[#163F7A]"
                        >
                          Hoy
                        </button>
                        <button
                          type="button"
                          onClick={() => changeMonth(1)}
                          aria-label="Mes siguiente"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#C6DCF5] bg-[#EFF6FF] text-[#0B1F3A]"
                        >
                          <ChevronRight className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#3B587A]">
                      {WEEKDAY_LABELS.map((dayName) => (
                        <div key={dayName} className="py-1">
                          {dayName}
                        </div>
                      ))}
                    </div>

                    <div className="mt-1 grid grid-cols-7 gap-1">
                      {calendarCells.map((cell, idx) => {
                        if (!cell.day || !cell.isoDate) {
                          return <div key={`empty-${idx}`} className="h-14 rounded-xl" />;
                        }

                        const dayItems = appointmentsByDate.get(cell.isoDate) ?? [];
                        const dayGcal = gcalEventsByDate.get(cell.isoDate) ?? [];
                        const totalCount = dayItems.length;
                        const gcalCount = dayGcal.length;
                        const isSelected = selectedDate === cell.isoDate;

                        return (
                          <button
                            key={cell.isoDate}
                            type="button"
                            onClick={() => setSelectedDate(cell.isoDate!)}
                            className={`flex h-14 flex-col items-center justify-between rounded-xl border p-1 transition-colors ${
                              isSelected
                                ? "border-[#163F7A] bg-[#163F7A] text-white"
                                : totalCount > 0 || gcalCount > 0
                                ? "border-[#9DB7DF] bg-[#EFF6FF] text-[#0B1F3A] hover:bg-[#DCE9FA]"
                                : "border-transparent bg-white text-[#3B587A] hover:border-[#C6DCF5]"
                            }`}
                          >
                            <span className="text-xs font-bold tabular-nums">{cell.day}</span>
                            <div className="flex items-center gap-0.5">
                              {totalCount > 0 && (
                                <span
                                  className={`rounded px-1 text-[9px] font-extrabold tabular-nums ${
                                    isSelected
                                      ? "bg-white/25 text-white"
                                      : "bg-[#163F7A] text-white"
                                  }`}
                                >
                                  {totalCount}
                                </span>
                              )}
                              {gcalCount > 0 && (
                                <span
                                  className={`rounded px-1 text-[9px] font-extrabold tabular-nums ${
                                    isSelected
                                      ? "bg-[#5996FF] text-white"
                                      : "bg-[#5996FF]/20 text-[#163F7A]"
                                  }`}
                                  title={`${gcalCount} evento(s) en Google Calendar`}
                                >
                                  G{gcalCount}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {!gcalNeedsAuth && gcalToken && (
                      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#EFF6FF] pt-2.5 text-[11px] font-semibold text-[#3B587A]">
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2.5 w-2.5 rounded bg-[#163F7A]" />
                          Citas EMMA
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="inline-block h-2.5 w-2.5 rounded bg-[#5996FF]" />
                          Eventos Google Calendar (G)
                        </span>
                      </div>
                    )}
                  </div>

                  {bookedDatesSorted.length > 0 && (
                    <div className="rounded-2xl border border-[#C6DCF5] bg-white p-4">
                      <p className="text-xs font-bold text-[#0B1F3A]">
                        Días con citas reservadas
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {bookedDatesSorted.map((d) => {
                          const count = appointmentsByDate.get(d)?.length ?? 0;
                          const isSel = selectedDate === d;
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => jumpToDate(d)}
                              className={`rounded-xl border px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                                isSel
                                  ? "border-[#163F7A] bg-[#163F7A] text-white"
                                  : "border-[#C6DCF5] bg-[#EFF6FF] text-[#0B1F3A]"
                              }`}
                            >
                              {d} ({count})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* Selected Day Agenda */}
                <div className="space-y-4 lg:col-span-6">
                  <div className="flex items-center justify-between rounded-2xl border border-[#C6DCF5] bg-white px-4 py-3">
                    <div>
                      <p className="text-xs font-bold text-[#163F7A]">Día seleccionado</p>
                      <h3 className="font-display text-sm font-extrabold text-[#0B1F3A]">
                        {formatReadableDate(selectedDate)}
                      </h3>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#0B1F3A] tabular-nums">
                      {selectedDayAppointments.length}{" "}
                      {selectedDayAppointments.length === 1 ? "cita" : "citas"}
                    </span>
                  </div>

                  {selectedDayAppointments.length === 0 ? (
                    <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm text-[#132A4A]">
                      Aún no hay citas EMMA este día.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {selectedDayAppointments.map((apt) => renderAppointmentCard(apt))}
                    </div>
                  )}

                  {!gcalNeedsAuth && gcalToken && (
                    <div className="space-y-2.5 rounded-2xl border border-[#C6DCF5] bg-white p-4">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-display text-xs font-extrabold uppercase tracking-wide text-[#163F7A]">
                          Google Calendar · {selectedDayGoogleEvents.length}{" "}
                          {selectedDayGoogleEvents.length === 1 ? "evento" : "eventos"}
                        </h4>
                        <button
                          type="button"
                          onClick={() => openCreateEventDraft(selectedDate)}
                          className="text-xs font-bold text-[#163F7A] hover:underline"
                        >
                          + Agregar aquí
                        </button>
                      </div>

                      {gcalLoading ? (
                        <p className="py-3 text-center text-xs text-[#3B587A]">
                          Cargando eventos de Google Calendar...
                        </p>
                      ) : selectedDayGoogleEvents.length === 0 ? (
                        <p className="py-2 text-xs text-[#3B587A]">
                          No hay eventos en Google Calendar para este día.
                        </p>
                      ) : (
                        <div className="space-y-2.5">
                          {selectedDayGoogleEvents.map((ev) => (
                            <div
                              key={ev.id}
                              className="rounded-xl border border-[#DCE9FA] bg-[#EFF6FF] p-3"
                            >
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="space-y-1">
                                  <p className="text-sm font-bold text-[#0B1F3A]">
                                    {ev.summary || "(Evento sin título)"}
                                  </p>
                                  <p className="text-xs font-semibold text-[#163F7A] tabular-nums">
                                    {getGoogleEventTimeLabel(ev)}
                                  </p>
                                  {ev.location && (
                                    <p className="text-xs text-[#3B587A]">{ev.location}</p>
                                  )}
                                  {ev.description && (
                                    <p className="whitespace-pre-line text-xs text-[#132A4A]">
                                      {ev.description}
                                    </p>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  {ev.htmlLink && (
                                    <a
                                      href={ev.htmlLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#C6DCF5] bg-white px-2.5 text-[11px] font-bold text-[#163F7A] hover:bg-[#DCE9FA]"
                                    >
                                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                                      <span>Abrir</span>
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openEditEventDraft(ev)}
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-[#C6DCF5] bg-white px-2.5 text-[11px] font-bold text-[#0B1F3A] hover:bg-[#DCE9FA]"
                                  >
                                    <Pencil className="h-3 w-3" aria-hidden="true" />
                                    <span>Editar</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => requestDeleteGoogleEvent(ev)}
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-[11px] font-bold text-red-700 hover:bg-red-50"
                                  >
                                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                                    <span>Eliminar</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : filteredAppointments.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#132A4A]">Aún no hay citas.</p>
            ) : (
              <div className="space-y-3">
                {filteredAppointments.map((apt) => renderAppointmentCard(apt))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Create / Edit Google Calendar Event Form Modal */}
      {eventDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gcal-form-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/45 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleDraftProceedToConfirm}
            className="w-full max-w-md space-y-4 rounded-3xl border border-[#C6DCF5] bg-white p-6 shadow-xl"
          >
            <h2
              id="gcal-form-title"
              className="font-display text-lg font-extrabold text-[#0B1F3A]"
            >
              {eventDraft.mode === "edit"
                ? "Editar evento en Google Calendar"
                : "Nuevo evento en Google Calendar"}
            </h2>

            <div>
              <label className="block text-xs font-bold text-[#0B1F3A]">Título del evento</label>
              <input
                type="text"
                required
                value={eventDraft.summary}
                onChange={(e) =>
                  setEventDraft((prev) => (prev ? { ...prev, summary: e.target.value } : null))
                }
                placeholder="Ej. Horario reservado · Junta docente"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#9DB7DF] bg-[#EFF6FF] px-3 text-sm text-[#0B1F3A]"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="sm:col-span-1">
                <label className="block text-xs font-bold text-[#0B1F3A]">Fecha</label>
                <input
                  type="date"
                  required
                  value={eventDraft.date}
                  onChange={(e) =>
                    setEventDraft((prev) => (prev ? { ...prev, date: e.target.value } : null))
                  }
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#9DB7DF] bg-[#EFF6FF] px-2.5 text-xs text-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0B1F3A]">Hora</label>
                <input
                  type="time"
                  required
                  value={eventDraft.startTime}
                  onChange={(e) =>
                    setEventDraft((prev) =>
                      prev ? { ...prev, startTime: e.target.value } : null
                    )
                  }
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#9DB7DF] bg-[#EFF6FF] px-2.5 text-xs text-[#0B1F3A]"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#0B1F3A]">Duración (min)</label>
                <select
                  value={eventDraft.durationMinutes}
                  onChange={(e) =>
                    setEventDraft((prev) =>
                      prev ? { ...prev, durationMinutes: Number(e.target.value) } : null
                    )
                  }
                  className="mt-1 min-h-[42px] w-full rounded-xl border border-[#9DB7DF] bg-[#EFF6FF] px-2.5 text-xs text-[#0B1F3A]"
                >
                  <option value={30}>30 min</option>
                  <option value={50}>50 min</option>
                  <option value={60}>60 min</option>
                  <option value={90}>90 min</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B1F3A]">
                Ubicación (opcional)
              </label>
              <input
                type="text"
                value={eventDraft.location}
                onChange={(e) =>
                  setEventDraft((prev) => (prev ? { ...prev, location: e.target.value } : null))
                }
                placeholder="Ej. Orientación Educativa · Planta Baja"
                className="mt-1 min-h-[42px] w-full rounded-xl border border-[#9DB7DF] bg-[#EFF6FF] px-3 text-xs text-[#0B1F3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#0B1F3A]">
                Descripción (opcional)
              </label>
              <textarea
                rows={3}
                value={eventDraft.description}
                onChange={(e) =>
                  setEventDraft((prev) =>
                    prev ? { ...prev, description: e.target.value } : null
                  )
                }
                placeholder="Notas adicionales para tu calendario"
                className="mt-1 w-full rounded-xl border border-[#9DB7DF] bg-[#EFF6FF] p-3 text-xs text-[#0B1F3A]"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEventDraft(null)}
                className="min-h-[40px] rounded-xl border border-[#C6DCF5] bg-white px-4 text-xs font-bold text-[#0B1F3A]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="min-h-[40px] rounded-xl bg-[#163F7A] px-4 text-xs font-bold text-white hover:bg-[#0F2D59]"
              >
                Revisar y confirmar
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Confirmation Modal for all Google Calendar API writes/deletes */}
      {pendingMutation && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gcal-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1F3A]/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md space-y-4 rounded-3xl border border-[#C6DCF5] bg-white p-6 shadow-xl">
            <h2
              id="gcal-confirm-title"
              className="font-display text-lg font-extrabold text-[#0B1F3A]"
            >
              {pendingMutation.title}
            </h2>

            <p className="text-sm leading-relaxed text-[#132A4A]">
              {pendingMutation.descriptionText}
            </p>

            <div className="rounded-2xl border border-[#DCE9FA] bg-[#EFF6FF] p-3.5 text-xs text-[#0B1F3A]">
              {pendingMutation.kind === "delete" ? (
                <div className="space-y-1">
                  <p className="font-bold text-red-800">{pendingMutation.eventSummary}</p>
                  <p className="tabular-nums text-[#3B587A]">
                    {pendingMutation.eventDateTimeLabel}
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="font-bold text-[#163F7A]">{pendingMutation.payload.summary}</p>
                  <p className="tabular-nums">
                    {formatReadableDate(pendingMutation.payload.date)} ·{" "}
                    {pendingMutation.payload.startTime} (
                    {pendingMutation.payload.durationMinutes ?? 50} min)
                  </p>
                  {pendingMutation.payload.location && (
                    <p className="text-[#3B587A]">{pendingMutation.payload.location}</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={mutationRunning}
                onClick={() => setPendingMutation(null)}
                className="min-h-[40px] rounded-xl border border-[#C6DCF5] bg-white px-4 text-xs font-bold text-[#0B1F3A] disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={mutationRunning}
                onClick={executePendingMutation}
                className={`min-h-[40px] rounded-xl px-4 text-xs font-bold text-white disabled:opacity-50 ${
                  pendingMutation.kind === "delete"
                    ? "bg-red-700 hover:bg-red-800"
                    : "bg-[#163F7A] hover:bg-[#0F2D59]"
                }`}
              >
                {mutationRunning ? "Procesando..." : pendingMutation.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
