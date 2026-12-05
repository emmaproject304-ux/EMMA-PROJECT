import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { ArrowLeft, Check, Download, PhoneCall, QrCode } from "lucide-react";
import {
  HELPLINES,
  SURVEY_AFTER_QUESTIONS,
  SURVEY_BEFORE_QUESTIONS,
} from "../data/emmaContent";
import type { AppSection, SurveyData } from "../types";
import { extractErrorMessage, fetchJson } from "../utils/api";

interface HelplinesAndCampusProps {
  onNavigate: (section: AppSection) => void;
}

export function HelplinesAndCampus({ onNavigate }: HelplinesAndCampusProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [surveys, setSurveys] = useState<SurveyData | null>(null);
  const [surveyPhase, setSurveyPhase] = useState<"before" | "after">("after");
  const [answers, setAnswers] = useState<Record<string, "si" | "no" | "poco">>({});
  const [surveySubmitted, setSurveySubmitted] = useState(false);
  const [surveyError, setSurveyError] = useState<string | null>(null);
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const shareUrl =
    typeof window !== "undefined" ? window.location.origin : "https://emma-cbtis304.app";

  useEffect(() => {
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 2,
      color: {
        dark: "#0B1F3A",
        light: "#FFFFFF",
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(""));

    if (qrCanvasRef.current) {
      void QRCode.toCanvas(qrCanvasRef.current, shareUrl, {
        width: 240,
        margin: 2,
        color: { dark: "#0B1F3A", light: "#FFFFFF" },
      });
    }
  }, [shareUrl]);

  useEffect(() => {
    fetchJson<{ surveys?: SurveyData }>("/api/surveys")
      .then(({ ok, data }) => {
        if (ok && data.surveys) setSurveys(data.surveys);
      })
      .catch(() => {});
  }, []);

  function handleCopyNumber(id: string, num: string) {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(num);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 2000);
    }
  }

  function handleDownloadQr() {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = "EMMA-CBTIS304-QR.png";
    link.click();
  }

  async function handleSurveySubmit(e: React.FormEvent) {
    e.preventDefault();
    setSurveyError(null);
    const questions =
      surveyPhase === "before" ? SURVEY_BEFORE_QUESTIONS : SURVEY_AFTER_QUESTIONS;
    for (const q of questions) {
      if (!answers[q.key]) {
        setSurveyError("Por favor responde las 4 preguntas antes de enviar.");
        return;
      }
    }

    try {
      const { ok, data } = await fetchJson<{ surveys?: SurveyData; error?: unknown }>(
        "/api/surveys",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ phase: surveyPhase, answers }),
        }
      );
      if (!ok || !data.surveys) {
        throw new Error(extractErrorMessage(data.error, "No se pudo guardar tu respuesta."));
      }
      setSurveys(data.surveys);
      setAnswers({});
      setSurveySubmitted(true);
      window.setTimeout(() => setSurveySubmitted(false), 4000);
    } catch (err: unknown) {
      setSurveyError(err instanceof Error ? err.message : "Error de envío.");
    }
  }

  const activeQuestions =
    surveyPhase === "before" ? SURVEY_BEFORE_QUESTIONS : SURVEY_AFTER_QUESTIONS;

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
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
          Líneas de ayuda
        </h1>
      </div>

      {/* Simple Vertical Stack of Helpline Cards matching reference video (00:30–00:34) */}
      <div className="space-y-4">
        {HELPLINES.map((line) => (
          <div
            key={line.id}
            className="rounded-3xl border-[1.5px] border-[#0B1F3A] bg-[#EFF6FF] p-5 shadow-xs"
          >
            <h2 className="font-display text-lg font-extrabold text-[#0B1F3A]">
              {line.name} · <span className="tabular-nums">{line.number}</span>
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#132A4A]">
              {line.availability}. {line.description}
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <a
                href={line.telHref}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-[#163F7A] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0F2D59] whitespace-nowrap"
              >
                <PhoneCall className="h-4 w-4" aria-hidden="true" />
                <span>Llamar ahora</span>
              </a>

              <button
                type="button"
                onClick={() => handleCopyNumber(line.id, line.number)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border-[1.5px] border-[#0B1F3A] bg-white px-4 py-2 text-sm font-bold text-[#0B1F3A] transition-colors hover:bg-[#DCE9FA] whitespace-nowrap"
              >
                {copiedId === line.id ? (
                  <>
                    <Check className="h-4 w-4 text-[#163F7A]" aria-hidden="true" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <span>Copiar</span>
                )}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Campus QR Card */}
      <div className="rounded-3xl bg-[#EFF6FF] p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-2 text-[#163F7A]">
          <QrCode className="h-5 w-5" aria-hidden="true" />
          <h2 className="font-display text-lg font-extrabold text-[#0B1F3A]">
            Código QR para el CBTIS 304
          </h2>
        </div>
        <p className="mt-1.5 text-sm text-[#132A4A]">
          Compártelo en pasillos y orientación educativa para entrar directo desde el celular.
        </p>

        <div className="mt-4 flex flex-col items-center rounded-2xl bg-white p-5">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt="Código QR de acceso directo a EMMA CBTIS 304"
              className="h-40 w-40 rounded-xl"
            />
          ) : (
            <canvas ref={qrCanvasRef} className="h-40 w-40 rounded-xl" />
          )}
          <p className="mt-2 font-mono text-[11px] text-[#3B587A] break-all text-center">
            {shareUrl}
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadQr}
          disabled={!qrDataUrl}
          className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#163F7A] px-4 py-2 text-sm font-bold text-white hover:bg-[#0F2D59] disabled:opacity-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Descargar QR (PNG)</span>
        </button>
      </div>

      {/* Anonymous Survey Card */}
      <div className="rounded-3xl bg-[#EFF6FF] p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-extrabold text-[#0B1F3A]">
            Encuesta rápida anónima
          </h2>
          <div className="inline-flex rounded-xl bg-white p-1">
            <button
              type="button"
              onClick={() => {
                setSurveyPhase("before");
                setAnswers({});
                setSurveyError(null);
              }}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                surveyPhase === "before" ? "bg-[#163F7A] text-white" : "text-[#0B1F3A]"
              }`}
            >
              Antes
            </button>
            <button
              type="button"
              onClick={() => {
                setSurveyPhase("after");
                setAnswers({});
                setSurveyError(null);
              }}
              className={`min-h-[34px] rounded-lg px-3 py-1 text-xs font-bold transition-colors ${
                surveyPhase === "after" ? "bg-[#163F7A] text-white" : "text-[#0B1F3A]"
              }`}
            >
              Después
            </button>
          </div>
        </div>

        <form onSubmit={handleSurveySubmit} className="mt-4 space-y-3">
          {activeQuestions.map((q) => {
            const counts = surveys?.[surveyPhase]?.[q.key];
            const total = counts ? counts.si + counts.no + counts.poco : 0;
            const siPct = total > 0 && counts ? Math.round((counts.si / total) * 100) : 0;

            return (
              <div key={q.key} className="rounded-2xl bg-white p-4">
                <p className="text-sm font-bold text-[#0B1F3A]">{q.label}</p>
                <div className="mt-2.5 flex items-center gap-2">
                  {(["si", "poco", "no"] as const).map((opt) => {
                    const selected = answers[q.key] === opt;
                    const label = opt === "si" ? "Sí" : opt === "poco" ? "Poco" : "No";
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setAnswers((prev) => ({ ...prev, [q.key]: opt }))}
                        className={`min-h-[36px] min-w-[58px] rounded-xl border px-3 py-1 text-xs font-bold transition-colors ${
                          selected
                            ? "border-[#163F7A] bg-[#163F7A] text-white"
                            : "border-[#9DB7DF] bg-[#EFF6FF] text-[#0B1F3A]"
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                {counts && total > 0 && (
                  <div className="mt-3 flex items-center gap-2 text-[11px] text-[#3B587A] tabular-nums">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#DCE9FA]">
                      <div className="h-full bg-[#163F7A]" style={{ width: `${siPct}%` }} />
                    </div>
                    <span>
                      Sí: {counts.si} · Poco: {counts.poco} · No: {counts.no}
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {surveyError && <p className="text-xs font-bold text-red-700">{surveyError}</p>}
          {surveySubmitted && (
            <p className="text-xs font-bold text-[#163F7A]">
              ¡Gracias por responder! Tu opinión ayuda a mejorar EMMA.
            </p>
          )}

          <button
            type="submit"
            className="min-h-[44px] w-full rounded-2xl bg-[#163F7A] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0F2D59]"
          >
            Enviar encuesta
          </button>
        </form>
      </div>
    </div>
  );
}
