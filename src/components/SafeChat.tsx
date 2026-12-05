import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CalendarCheck2,
  HeartHandshake,
  Send,
  Trash2,
} from "lucide-react";
import type { AppSection, ChatMessage } from "../types";
import { extractErrorMessage, fetchJson } from "../utils/api";

interface SafeChatProps {
  onNavigate: (section: AppSection) => void;
}

const STARTER_PROMPTS = [
  "Me siento con mucha ansiedad por los exámenes",
  "He estado triste o sin ganas últimamente",
  "Tuve un problema y no sé si pedir cita",
  "Solo necesito desahogarme un momento",
];

function getInitialMessage(): ChatMessage {
  return {
    id: "emma-welcome",
    role: "assistant",
    content:
      "Hola, soy un chatbot llamado EMMA. Este es un espacio seguro, confidencial y 100% anónimo para estudiantes del CBTIS 304: no necesito tu nombre, matrícula ni correo.\n\nPara acompañarte mejor hoy, cuéntame con total libertad: ¿cómo te sientes en este momento o qué situación te preocupa?",
    timestamp: new Date().toLocaleTimeString("es-MX", {
      hour: "2-digit",
      minute: "2-digit",
    }),
    suggestedAction: "none",
    emotionalTone: "calma",
    quickReplies: [],
  };
}

export function SafeChat({ onNavigate }: SafeChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => [getInitialMessage()]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch("/api/health").catch(() => {});
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isLoading]);

  async function sendMessage(textToSend: string) {
    const trimmed = textToSend.trim();
    if (!trimmed || isLoading) return;

    setErrorMsg(null);
    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
      timestamp: new Date().toLocaleTimeString("es-MX", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setIsLoading(true);

    try {
      const { ok, data } = await fetchJson<{
        reply?: string;
        suggestedAction?: ChatMessage["suggestedAction"];
        emotionalTone?: ChatMessage["emotionalTone"];
        quickReplies?: string[];
        error?: unknown;
      }>("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });

      if (!ok || !data.reply) {
        throw new Error(
          extractErrorMessage(
            data.error,
            "No pudimos recibir respuesta del servidor en este momento."
          )
        );
      }

      const assistantMsg: ChatMessage = {
        id: `emma-${Date.now()}`,
        role: "assistant",
        content: data.reply,
        timestamp: new Date().toLocaleTimeString("es-MX", {
          hour: "2-digit",
          minute: "2-digit",
        }),
        suggestedAction: data.suggestedAction ?? "none",
        emotionalTone: data.emotionalTone ?? "acompanamiento",
        quickReplies: data.quickReplies ?? [],
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message && err.message !== "[object Object]"
          ? err.message
          : "Ocurrió un problema de conexión.";
      setErrorMsg(msg);
    } finally {
      setIsLoading(false);
    }
  }

  function handleClearSession() {
    setMessages([getInitialMessage()]);
    setErrorMsg(null);
    setInput("");
  }

  const lastAssistant = [...messages]
    .reverse()
    .find((m) => m.role === "assistant");

  const activeQuickPrompts =
    messages.length <= 1
      ? STARTER_PROMPTS
      : lastAssistant?.quickReplies && lastAssistant.quickReplies.length > 0
      ? lastAssistant.quickReplies
      : [];

  return (
    <section className="mx-auto max-w-2xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Top Bar: ← Inicio + Borrar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate("inicio")}
          className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-bold text-[#0B1F3A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Inicio</span>
        </button>

        <button
          type="button"
          onClick={handleClearSession}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl bg-white/60 px-3 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-white/90"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Borrar chat</span>
        </button>
      </div>

      <h1 className="mt-3 font-display text-2xl font-extrabold text-[#0B1F3A] sm:text-3xl">
        Chatbot EMMA
      </h1>

      {/* Clean Single-Card Teen Chat Interface matching reference video */}
      <div className="mt-4 flex flex-col overflow-hidden rounded-3xl bg-[#EFF6FF] p-3.5 shadow-sm sm:p-5">
        {/* Messages Viewport */}
        <div
          ref={scrollRef}
          className="flex-1 space-y-3.5 overflow-y-auto px-1 py-2"
          style={{ minHeight: "320px", maxHeight: "460px" }}
        >
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed sm:text-[0.95rem] ${
                    isUser
                      ? "rounded-tr-sm bg-[#163F7A] text-white"
                      : "rounded-tl-sm bg-[#DCE9FA] text-[#0B1F3A]"
                  }`}
                >
                  <p className="whitespace-pre-line">{msg.content}</p>
                </div>
              </div>
            );
          })}

          {isLoading && (
            <div className="flex items-start">
              <div className="rounded-2xl rounded-tl-sm bg-[#DCE9FA] px-4 py-3 text-sm text-[#132A4A]">
                EMMA está escribiendo...
              </div>
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
            >
              <p className="font-bold">No se pudo completar el mensaje</p>
              <p className="mt-1 text-xs leading-relaxed text-red-800">{errorMsg}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate("auxilios")}
                  className="rounded-xl border border-[#C6DCF5] bg-white px-3 py-1.5 text-xs font-bold text-[#0B1F3A]"
                >
                  Ir a Primeros auxilios
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("ayuda")}
                  className="rounded-xl bg-[#B91C1C] px-3 py-1.5 text-xs font-bold text-white"
                >
                  Ver Líneas 24/7
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Context Action Suggestion Banner */}
        {lastAssistant?.suggestedAction && lastAssistant.suggestedAction !== "none" && (
          <div className="mt-3 rounded-2xl border border-[#9DB7DF] bg-[#DCE9FA] p-3.5">
            {lastAssistant.suggestedAction === "crisis_helpline" && (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#991B1B] sm:text-sm">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>No estás solo/a. Llama ahora a apoyo profesional 24/7.</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("ayuda")}
                  className="min-h-[38px] rounded-xl bg-[#B91C1C] px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap"
                >
                  Ver líneas 24/7
                </button>
              </div>
            )}

            {lastAssistant.suggestedAction === "book_appointment" && (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] sm:text-sm">
                  <CalendarCheck2 className="h-4 w-4 shrink-0 text-[#163F7A]" aria-hidden="true" />
                  <span>Si lo deseas, puedes apartar una cita con la psicóloga escolar.</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("citas")}
                  className="min-h-[38px] rounded-xl bg-[#163F7A] px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap"
                >
                  Pedir cita
                </button>
              </div>
            )}

            {lastAssistant.suggestedAction === "first_aid" && (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] sm:text-sm">
                  <HeartHandshake className="h-4 w-4 shrink-0 text-[#163F7A]" aria-hidden="true" />
                  <span>¿Probamos una respiración guiada de 2 minutos?</span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate("auxilios")}
                  className="min-h-[38px] rounded-xl bg-[#163F7A] px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap"
                >
                  Primeros auxilios
                </button>
              </div>
            )}
          </div>
        )}

        {/* Quick Prompts (matches video's stacked soft buttons) */}
        {activeQuickPrompts.length > 0 && (
          <div className="mt-3 flex flex-col gap-2">
            {activeQuickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={isLoading}
                onClick={() => sendMessage(prompt)}
                className="min-h-[40px] w-full rounded-full border border-[#0B1F3A]/45 bg-white px-4 py-2 text-center text-xs font-medium text-[#0B1F3A] transition-colors hover:bg-[#DCE9FA] disabled:opacity-50 sm:text-sm"
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="mt-3.5 flex items-center gap-2"
        >
          <label htmlFor="emma-chat-input" className="sr-only">
            Escribe cómo te sientes de forma anónima
          </label>
          <input
            id="emma-chat-input"
            type="text"
            maxLength={1500}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Escribe aquí con confianza..."
            className="min-h-[46px] flex-1 rounded-2xl border border-[#9DB7DF] bg-white px-4 text-sm text-[#0B1F3A] placeholder:text-[#5B789A] focus:border-[#163F7A] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl bg-[#163F7A] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0F2D59] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            <span>Enviar</span>
          </button>
        </form>
      </div>

      <p className="mt-3 text-center text-xs font-medium text-[#0B1F3A]">
        EMMA es un apoyo, no reemplaza a un profesional. Si estás en peligro, llama al 911.
      </p>
    </section>
  );
}
