import { useEffect, useState } from "react";
import { ArrowLeft, Check, Eraser } from "lucide-react";
import { EMOTION_GUIDES } from "../data/emmaContent";
import type { AppSection } from "../types";

interface EmotionalFirstAidProps {
  onNavigate: (section: AppSection) => void;
}

type BreathingMode = "478" | "box";

interface BreathStep {
  label: string;
  seconds: number;
  scale: number;
}

const BREATHING_PATTERNS: Record<BreathingMode, BreathStep[]> = {
  box: [
    { label: "Inhala", seconds: 4, scale: 1.12 },
    { label: "Sostén", seconds: 4, scale: 1.12 },
    { label: "Exhala", seconds: 4, scale: 0.9 },
    { label: "Pausa", seconds: 4, scale: 0.9 },
  ],
  "478": [
    { label: "Inhala", seconds: 4, scale: 1.12 },
    { label: "Sostén", seconds: 7, scale: 1.12 },
    { label: "Exhala", seconds: 8, scale: 0.9 },
  ],
};

const TOTAL_CYCLES = 5;

const GROUNDING_STEPS = [
  { count: 5, label: "5 cosas que puedes ver a tu alrededor" },
  { count: 4, label: "4 cosas que puedes tocar ahora mismo" },
  { count: 3, label: "3 sonidos que puedes escuchar" },
  { count: 2, label: "2 aromas que puedas percibir" },
  { count: 1, label: "1 cosa buena o frase de calma para ti" },
];

export function EmotionalFirstAid({ onNavigate }: EmotionalFirstAidProps) {
  const [mode, setMode] = useState<BreathingMode>("box");
  const [isRunning, setIsRunning] = useState(false);
  const [breathState, setBreathState] = useState(() => ({
    stepIndex: 0,
    secondsLeft: BREATHING_PATTERNS.box[0].seconds,
    cycles: 0,
  }));

  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);
  const [selectedEmotionId, setSelectedEmotionId] = useState(EMOTION_GUIDES[0].id);
  const [privateNote, setPrivateNote] = useState("");
  const [releasedMessage, setReleasedMessage] = useState(false);

  const steps = BREATHING_PATTERNS[mode];
  const currentStep = steps[breathState.stepIndex] ?? steps[0];

  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => {
      setBreathState((prev) => {
        if (prev.secondsLeft > 1) {
          return { ...prev, secondsLeft: prev.secondsLeft - 1 };
        }
        const nextIdx = (prev.stepIndex + 1) % steps.length;
        const nextCycles = nextIdx === 0 ? prev.cycles + 1 : prev.cycles;
        if (nextCycles >= TOTAL_CYCLES) {
          setIsRunning(false);
          return {
            stepIndex: 0,
            secondsLeft: steps[0].seconds,
            cycles: TOTAL_CYCLES,
          };
        }
        return {
          stepIndex: nextIdx,
          secondsLeft: steps[nextIdx].seconds,
          cycles: nextCycles,
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRunning, steps]);

  function handleModeChange(nextMode: BreathingMode) {
    setIsRunning(false);
    setMode(nextMode);
    setBreathState({
      stepIndex: 0,
      secondsLeft: BREATHING_PATTERNS[nextMode][0].seconds,
      cycles: 0,
    });
  }

  function handleStopBreathing() {
    setIsRunning(false);
    setBreathState({
      stepIndex: 0,
      secondsLeft: steps[0].seconds,
      cycles: 0,
    });
  }

  function toggleGroundingStep(count: number) {
    setCheckedSteps((prev) =>
      prev.includes(count) ? prev.filter((item) => item !== count) : [...prev, count]
    );
  }

  function handleReleaseThought() {
    setPrivateNote("");
    setReleasedMessage(true);
    window.setTimeout(() => setReleasedMessage(false), 3500);
  }

  const activeEmotion =
    EMOTION_GUIDES.find((e) => e.id === selectedEmotionId) ?? EMOTION_GUIDES[0];

  const displayedCycle = Math.min(breathState.cycles + 1, TOTAL_CYCLES);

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
          Primeros auxilios · Respiración guiada
        </h1>
      </div>

      {/* Simple Centered Breathing Card matching reference video (00:23–00:28) */}
      <div className="rounded-3xl bg-[#EFF6FF] p-5 shadow-sm sm:p-7">
        <p className="text-sm font-medium text-[#132A4A]">
          Siéntate cómodo y sigue el círculo. 5 ciclos.
        </p>

        <div className="mt-4">
          <label
            htmlFor="breath-rhythm"
            className="block text-sm font-bold text-[#0B1F3A]"
          >
            Ritmo
          </label>
          <select
            id="breath-rhythm"
            value={mode}
            onChange={(e) => handleModeChange(e.target.value as BreathingMode)}
            className="mt-1.5 min-h-[44px] w-full rounded-2xl border border-[#0B1F3A]/45 bg-white px-3.5 text-sm font-medium text-[#0B1F3A] focus:border-[#163F7A] focus:outline-none"
          >
            <option value="box">Inhala 4 s · Sostén 4 s · Exhala 4 s · Pausa 4 s</option>
            <option value="478">Inhala 4 s · Sostén 7 s · Exhala 8 s</option>
          </select>
        </div>

        {/* Breathing Circle */}
        <div className="my-7 flex flex-col items-center justify-center">
          <div
            className="flex h-44 w-44 flex-col items-center justify-center rounded-full bg-[#163F7A] text-white shadow-md transition-transform duration-1000 ease-in-out sm:h-48 sm:w-48"
            style={{ transform: `scale(${isRunning ? currentStep.scale : 1})` }}
          >
            <span className="text-sm font-bold text-[#DCE9FA]">
              {isRunning ? currentStep.label : breathState.cycles === TOTAL_CYCLES ? "¡Bien!" : "Listo"}
            </span>
            <span className="mt-1 font-mono text-4xl font-extrabold tabular-nums">
              {isRunning ? breathState.secondsLeft : "•"}
            </span>
          </div>

          <p className="mt-4 text-sm font-medium text-[#132A4A] tabular-nums">
            Ciclo {displayedCycle} de {TOTAL_CYCLES}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => {
              if (!isRunning && breathState.cycles >= TOTAL_CYCLES) {
                setBreathState({
                  stepIndex: 0,
                  secondsLeft: steps[0].seconds,
                  cycles: 0,
                });
              }
              setIsRunning((r) => !r);
            }}
            className="min-h-[46px] rounded-2xl bg-[#163F7A] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#0F2D59]"
          >
            {isRunning ? "Pausar" : "Comenzar"}
          </button>

          <button
            type="button"
            onClick={handleStopBreathing}
            className="min-h-[46px] rounded-2xl border border-[#0B1F3A] bg-white px-4 py-2.5 text-sm font-bold text-[#0B1F3A] transition-colors hover:bg-[#DCE9FA]"
          >
            Detener
          </button>
        </div>
      </div>

      {/* Anclaje 5-4-3-2-1 Card (matches video 00:23–00:27) */}
      <div className="rounded-3xl bg-[#EFF6FF] p-5 shadow-sm sm:p-6">
        <p className="text-sm leading-relaxed text-[#0B1F3A]">
          <strong className="font-extrabold">Si aún sientes mucha angustia:</strong> mira 5 cosas
          a tu alrededor, toca 4, escucha 3, huele 2 y nombra 1 sabor. Luego habla con alguien de
          confianza o abre «Líneas de ayuda».
        </p>

        <div className="mt-4 space-y-2">
          {GROUNDING_STEPS.map((step) => {
            const done = checkedSteps.includes(step.count);
            return (
              <button
                key={step.count}
                type="button"
                onClick={() => toggleGroundingStep(step.count)}
                className={`flex min-h-[46px] w-full items-center gap-3 rounded-2xl border px-3.5 py-2 text-left text-sm transition-colors ${
                  done
                    ? "border-[#163F7A] bg-[#DCE9FA] font-semibold text-[#0B1F3A]"
                    : "border-[#C6DCF5] bg-white text-[#132A4A] hover:bg-[#F8FBFF]"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                    done ? "bg-[#163F7A] text-white" : "bg-[#EBF3FD] text-[#163F7A]"
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : step.count}
                </span>
                <span>{step.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate("ayuda")}
            className="text-xs font-bold text-[#163F7A] underline"
          >
            Abrir Líneas de ayuda
          </button>
          {checkedSteps.length > 0 && (
            <button
              type="button"
              onClick={() => setCheckedSteps([])}
              className="text-xs font-semibold text-[#3B587A] hover:underline"
            >
              Reiniciar lista
            </button>
          )}
        </div>
      </div>

      {/* Quick Emotion Guide */}
      <div className="rounded-3xl bg-[#EFF6FF] p-5 shadow-sm sm:p-6">
        <h2 className="font-display text-lg font-extrabold text-[#0B1F3A]">
          ¿Qué estoy sintiendo?
        </h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {EMOTION_GUIDES.map((emotion) => {
            const active = emotion.id === activeEmotion.id;
            return (
              <button
                key={emotion.id}
                type="button"
                onClick={() => setSelectedEmotionId(emotion.id)}
                className={`min-h-[38px] rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? "bg-[#163F7A] text-white"
                    : "border border-[#9DB7DF] bg-white text-[#0B1F3A] hover:bg-[#DCE9FA]"
                }`}
              >
                {emotion.title.split(" ")[0]}
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-3 rounded-2xl bg-white p-4">
          <h3 className="font-display text-base font-bold text-[#0B1F3A]">
            {activeEmotion.title}
          </h3>
          <p className="text-sm leading-relaxed text-[#132A4A]">{activeEmotion.whatItIs}</p>
          <ul className="space-y-1.5 text-sm text-[#132A4A]">
            {activeEmotion.immediateSteps.map((step) => (
              <li key={step}>· {step}</li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => onNavigate("citas")}
            className="inline-flex pt-1 text-xs font-bold text-[#163F7A] underline"
          >
            ¿Necesitas hablar con la psicóloga? Pedir cita
          </button>
        </div>
      </div>

      {/* Ephemeral Local Thought Release */}
      <div className="rounded-3xl bg-[#EFF6FF] p-5 shadow-sm sm:p-6">
        <h2 className="font-display text-lg font-extrabold text-[#0B1F3A]">
          Desahogo privado (no se guarda)
        </h2>
        <p className="mt-1 text-xs text-[#132A4A]">
          Lo que escribas aquí vive solo en tu pantalla y se borra al presionar el botón.
        </p>
        <textarea
          rows={3}
          value={privateNote}
          onChange={(e) => setPrivateNote(e.target.value)}
          placeholder="Escribe libremente lo que sientes hoy..."
          className="mt-3 w-full rounded-2xl border border-[#9DB7DF] bg-white p-3.5 text-sm text-[#0B1F3A] placeholder:text-[#5B789A] focus:border-[#163F7A] focus:outline-none"
        />
        <div className="mt-3 flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#132A4A]">
            {releasedMessage ? "Listo, texto borrado." : "100% efímero."}
          </span>
          <button
            type="button"
            onClick={handleReleaseThought}
            disabled={!privateNote.trim()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#163F7A] px-4 py-2 text-xs font-bold text-white disabled:opacity-45"
          >
            <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Soltar y borrar</span>
          </button>
        </div>
      </div>
    </div>
  );
}
