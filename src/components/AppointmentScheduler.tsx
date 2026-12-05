import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Copy } from "lucide-react";
import { APPOINTMENT_CATEGORIES } from "../data/emmaContent";
import type { AppSection, SlotItem } from "../types";
import { extractErrorMessage, fetchJson } from "../utils/api";

interface AppointmentSchedulerProps {
  onNavigate: (section: AppSection) => void;
}

type SchedulerTab = "request" | "lookup";

interface LookupResult {
  folio: string;
  controlNumber: string;
  date: string;
  slot: string;
  shift: string;
  category: string;
  status: string;
  psychologistNote: string;
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function AppointmentScheduler({ onNavigate }: AppointmentSchedulerProps) {
  const [activeTab, setActiveTab] = useState<SchedulerTab>("request");

  // Booking State
  const [date, setDate] = useState<string>(getTodayDateString());
  const [shift, setShift] = useState<"Matutino" | "Vespertino">("Matutino");
  const [matutinoSlots, setMatutinoSlots] = useState<SlotItem[]>([]);
  const [vespertinoSlots, setVespertinoSlots] = useState<SlotItem[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string>("");

  const [category, setCategory] = useState<string>(APPOINTMENT_CATEGORIES[0]);
  const [gradeSemester, setGradeSemester] = useState<string>("Prefiero no decirlo");
  const [controlNumber, setControlNumber] = useState<string>("");
  const [hadPriorTalk, setHadPriorTalk] = useState<string>("No");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [createdFolio, setCreatedFolio] = useState<{
    folio: string;
    date: string;
    slot: string;
    shift: string;
  } | null>(null);
  const [copiedFolio, setCopiedFolio] = useState(false);

  // Lookup State
  const [lookupFolio, setLookupFolio] = useState("");
  const [lookupControlNumber, setLookupControlNumber] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<LookupResult | null>(null);

  const loadSlots = useCallback(async (targetDate: string) => {
    setSlotsLoading(true);
    try {
      const { ok, data } = await fetchJson<{
        matutino?: SlotItem[];
        vespertino?: SlotItem[];
      }>(`/api/slots?date=${encodeURIComponent(targetDate)}`);
      if (ok) {
        setMatutinoSlots(data.matutino ?? []);
        setVespertinoSlots(data.vespertino ?? []);
      } else {
        setMatutinoSlots([]);
        setVespertinoSlots([]);
      }
    } catch {
      setMatutinoSlots([]);
      setVespertinoSlots([]);
    } finally {
      setSlotsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSlots(date);
  }, [date, loadSlots]);

  const visibleSlots = shift === "Matutino" ? matutinoSlots : vespertinoSlots;

  // Auto-select first available slot when slots load or shift changes
  useEffect(() => {
    if (visibleSlots.length === 0) return;
    const stillValid = visibleSlots.some((s) => s.time === selectedSlot && s.available);
    if (!stillValid) {
      const firstFree = visibleSlots.find((s) => s.available);
      setSelectedSlot(firstFree ? firstFree.time : "");
    }
  }, [visibleSlots, selectedSlot]);

  async function handleBookingSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setCreatedFolio(null);
    setSubmitting(true);

    try {
      const { ok, data } = await fetchJson<{
        appointment?: {
          folio: string;
          date: string;
          slot: string;
          shift: string;
        };
        error?: unknown;
      }>("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          screeningIntent: "necesidad_emocional",
          controlNumber,
          shift,
          gradeSemester,
          category,
          hadPriorTalk,
          date,
          slot: selectedSlot,
        }),
      });

      if (!ok || !data.appointment) {
        throw new Error(extractErrorMessage(data.error, "No se pudo registrar tu cita."));
      }

      setCreatedFolio(data.appointment);
      setControlNumber("");
      void loadSlots(date);
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : "Error al enviar la solicitud.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);
    setLookupLoading(true);
    try {
      const { ok, data } = await fetchJson<LookupResult & { error?: unknown }>(
        "/api/appointments/lookup",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            folio: lookupFolio,
            controlNumber: lookupControlNumber,
          }),
        }
      );
      if (!ok) {
        throw new Error(extractErrorMessage(data.error, "No se encontró el folio."));
      }
      setLookupResult(data);
    } catch (err: unknown) {
      setLookupError(err instanceof Error ? err.message : "Error de consulta.");
    } finally {
      setLookupLoading(false);
    }
  }

  function copyFolioText(folio: string) {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(folio);
      setCopiedFolio(true);
      window.setTimeout(() => setCopiedFolio(false), 2500);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-6 sm:px-6 sm:py-8">
      <div>
        <button
          type="button"
          onClick={() => onNavigate("inicio")}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-bold text-[#0B1F3A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Inicio</span>
        </button>

        <h1 className="mt-3 font-display text-2xl font-extrabold text-[#0B1F3A] sm:text-3xl">
          Reservar cita con la psicóloga
        </h1>
      </div>

      {/* Simple Toggle: Reservar vs Consultar */}
      <div className="inline-flex rounded-2xl bg-[#EFF6FF]/75 p-1">
        <button
          type="button"
          onClick={() => setActiveTab("request")}
          className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
            activeTab === "request"
              ? "bg-[#163F7A] text-white"
              : "text-[#0B1F3A] hover:bg-white/60"
          }`}
        >
          Pedir cita
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("lookup")}
          className={`min-h-[40px] rounded-xl px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap ${
            activeTab === "lookup"
              ? "bg-[#163F7A] text-white"
              : "text-[#0B1F3A] hover:bg-white/60"
          }`}
        >
          Consultar mi folio
        </button>
      </div>

      {activeTab === "request" && (
        <form
          onSubmit={handleBookingSubmit}
          className="space-y-4 rounded-3xl bg-[#EFF6FF] p-5 shadow-sm sm:p-7"
        >
          <div>
            <label htmlFor="cita-date" className="block text-sm font-bold text-[#0B1F3A]">
              Fecha de atención
            </label>
            <input
              id="cita-date"
              type="date"
              min={getTodayDateString()}
              value={date}
              onChange={(e) => {
                setDate(e.target.value);
                setSelectedSlot("");
              }}
              className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 text-sm text-[#0B1F3A] focus:border-[#163F7A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cita-shift" className="block text-sm font-bold text-[#0B1F3A]">
              Turno del plantel
            </label>
            <select
              id="cita-shift"
              value={shift}
              onChange={(e) => {
                setShift(e.target.value as "Matutino" | "Vespertino");
                setSelectedSlot("");
              }}
              className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 text-sm text-[#0B1F3A] focus:border-[#163F7A] focus:outline-none"
            >
              <option value="Matutino">Matutino</option>
              <option value="Vespertino">Vespertino</option>
            </select>
          </div>

          <div>
            <label htmlFor="cita-slot" className="block text-sm font-bold text-[#0B1F3A]">
              Horario disponible
            </label>
            <select
              id="cita-slot"
              value={selectedSlot}
              disabled={slotsLoading}
              onChange={(e) => setSelectedSlot(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 font-mono text-sm text-[#0B1F3A] focus:border-[#163F7A] focus:outline-none"
            >
              {slotsLoading ? (
                <option value="">Cargando horarios...</option>
              ) : visibleSlots.every((s) => !s.available) ? (
                <option value="">Sin horarios disponibles este día</option>
              ) : (
                visibleSlots.map((s) => {
                  const hour = Number(s.time.split(":")[0]);
                  const label =
                    hour < 12
                      ? `${hour}:00 AM`
                      : hour === 12
                      ? "12:00 PM"
                      : `${hour - 12}:00 PM`;
                  return (
                    <option key={s.time} value={s.time} disabled={!s.available}>
                      {label} ({s.time}) {s.available ? "· Disponible" : "· Ocupado"}
                    </option>
                  );
                })
              )}
            </select>
          </div>

          <div>
            <label htmlFor="cita-category" className="block text-sm font-bold text-[#0B1F3A]">
              Tema principal de la cita
            </label>
            <select
              id="cita-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 text-sm text-[#0B1F3A] focus:border-[#163F7A] focus:outline-none"
            >
              {APPOINTMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cita-semester" className="block text-sm font-bold text-[#0B1F3A]">
              Semestre (opcional)
            </label>
            <select
              id="cita-semester"
              value={gradeSemester}
              onChange={(e) => setGradeSemester(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 text-sm text-[#0B1F3A] focus:border-[#163F7A] focus:outline-none"
            >
              <option value="Prefiero no decirlo">Prefiero no decirlo</option>
              <option value="1er Semestre">1er Semestre</option>
              <option value="2do Semestre">2do Semestre</option>
              <option value="3er Semestre">3er Semestre</option>
              <option value="4to Semestre">4to Semestre</option>
              <option value="5to Semestre">5to Semestre</option>
              <option value="6to Semestre">6to Semestre</option>
            </select>
          </div>

          <div>
            <label htmlFor="cita-control" className="block text-sm font-bold text-[#0B1F3A]">
              Número de control escolar
            </label>
            <input
              id="cita-control"
              type="text"
              required
              maxLength={20}
              value={controlNumber}
              onChange={(e) => setControlNumber(e.target.value)}
              placeholder="Ej. 23311053040123"
              className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 font-mono text-sm text-[#0B1F3A] placeholder:font-sans placeholder:text-[#5B789A] focus:border-[#163F7A] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="cita-prior" className="block text-sm font-bold text-[#0B1F3A]">
              ¿Has hablado con alguien sobre esto antes?
            </label>
            <select
              id="cita-prior"
              value={hadPriorTalk}
              onChange={(e) => setHadPriorTalk(e.target.value)}
              className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 text-sm text-[#0B1F3A] focus:border-[#163F7A] focus:outline-none"
            >
              <option value="No">No</option>
              <option value="Sí">Sí</option>
              <option value="Con un docente o tutor">Con un docente o tutor</option>
              <option value="Ya he acudido a psicología antes">
                Ya he acudido a psicología antes
              </option>
            </select>
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-900"
            >
              {submitError}
            </div>
          )}

          {createdFolio && (
            <div className="rounded-2xl border border-[#163F7A] bg-white p-4">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#163F7A]" aria-hidden="true" />
                <div className="flex-1">
                  <p className="font-display text-sm font-extrabold text-[#0B1F3A]">
                    ¡Cita reservada!
                  </p>
                  <p className="mt-1 text-xs text-[#132A4A]">
                    Guarda tu folio y usa tu número de control escolar si quieres revisar el estado
                    después.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#EFF6FF] p-3">
                    <div>
                      <p className="font-mono text-lg font-extrabold text-[#163F7A]">
                        {createdFolio.folio}
                      </p>
                      <p className="font-mono text-xs text-[#0B1F3A] tabular-nums">
                        {createdFolio.date} · {createdFolio.slot} ({createdFolio.shift})
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyFolioText(createdFolio.folio)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#9DB7DF] bg-white px-3 py-1.5 text-xs font-bold text-[#0B1F3A]"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{copiedFolio ? "Copiado" : "Copiar folio"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div className="pt-1">
            <button
              type="submit"
              disabled={submitting || !selectedSlot}
              className="min-h-[48px] w-full rounded-2xl bg-[#163F7A] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0F2D59] disabled:opacity-50 sm:w-auto"
            >
              {submitting ? "Reservando..." : "Reservar cita"}
            </button>
          </div>

          <p className="text-xs leading-relaxed text-[#132A4A]">
            Solo la psicóloga puede ver tus datos en su calendario privado. Si tienes una urgencia,
            avisa a un docente o abre{" "}
            <button
              type="button"
              onClick={() => onNavigate("ayuda")}
              className="font-bold underline"
            >
              Líneas de ayuda
            </button>
            .
          </p>
        </form>
      )}

      {activeTab === "lookup" && (
        <div className="rounded-3xl bg-[#EFF6FF] p-5 shadow-sm sm:p-7">
          <h2 className="font-display text-lg font-extrabold text-[#0B1F3A]">
            Consultar el estado de mi folio
          </h2>
          <p className="mt-1 text-sm text-[#132A4A]">
            Ingresa tu folio (por ejemplo <span className="font-mono">CITA-3041</span>) y tu número
            de control escolar.
          </p>

          <form onSubmit={handleLookupSubmit} className="mt-4 space-y-4">
            <div>
              <label htmlFor="lookup-folio" className="block text-sm font-bold text-[#0B1F3A]">
                Folio de cita
              </label>
              <input
                id="lookup-folio"
                type="text"
                value={lookupFolio}
                onChange={(e) => setLookupFolio(e.target.value)}
                placeholder="CITA-XXXX"
                className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 font-mono text-sm uppercase text-[#0B1F3A] focus:border-[#163F7A] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="lookup-control" className="block text-sm font-bold text-[#0B1F3A]">
                Número de control escolar
              </label>
              <input
                id="lookup-control"
                type="text"
                maxLength={20}
                value={lookupControlNumber}
                onChange={(e) => setLookupControlNumber(e.target.value)}
                placeholder="Ej. 23311053040123"
                className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 font-mono text-sm text-[#0B1F3A] placeholder:font-sans focus:border-[#163F7A] focus:outline-none"
              />
            </div>

            {lookupError && (
              <div
                role="alert"
                className="rounded-2xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-900"
              >
                {lookupError}
              </div>
            )}

            <button
              type="submit"
              disabled={lookupLoading}
              className="min-h-[46px] rounded-2xl bg-[#163F7A] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#0F2D59] disabled:opacity-50"
            >
              {lookupLoading ? "Buscando..." : "Consultar estado"}
            </button>
          </form>

          {lookupResult && (
            <div className="mt-5 rounded-2xl border border-[#9DB7DF] bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCE9FA] pb-2.5">
                <span className="font-mono text-base font-extrabold text-[#163F7A]">
                  {lookupResult.folio}
                </span>
                <span className="text-xs font-bold text-[#0B1F3A]">
                  Estado: {lookupResult.status}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-xs text-[#3B587A]">Fecha y hora</p>
                  <p className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                    {lookupResult.date} · {lookupResult.slot}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#3B587A]">Turno</p>
                  <p className="font-bold text-[#0B1F3A]">{lookupResult.shift}</p>
                </div>
                <div>
                  <p className="text-xs text-[#3B587A]">No. de control</p>
                  <p className="font-mono font-bold text-[#0B1F3A] tabular-nums">
                    {lookupResult.controlNumber}
                  </p>
                </div>
              </div>
              {lookupResult.psychologistNote && (
                <div className="mt-3 rounded-xl bg-[#EFF6FF] p-3 text-xs text-[#0B1F3A]">
                  <p className="font-bold text-[#163F7A]">Nota de la psicóloga:</p>
                  <p className="mt-1">{lookupResult.psychologistNote}</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
