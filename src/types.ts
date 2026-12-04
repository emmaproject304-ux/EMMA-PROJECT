export type AppSection = "inicio" | "chat" | "auxilios" | "citas" | "ayuda" | "admin";

export interface PsychologistAppointment {
  id: string;
  folio: string;
  alias: string;
  controlNumber: string;
  shift: "Matutino" | "Vespertino";
  gradeSemester: string;
  category: string;
  reasonSummary: string;
  hadPriorTalk: string;
  priority: "normal" | "prioritaria" | "urgente";
  date: string;
  slot: string;
  status: "Pendiente" | "Confirmada" | "Reprogramada" | "Atendida";
  psychologistNote: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  suggestedAction?: "none" | "first_aid" | "book_appointment" | "crisis_helpline";
  emotionalTone?: "calma" | "acompanamiento" | "prioritario" | "urgente";
  quickReplies?: string[];
}

export interface SlotItem {
  time: string;
  shift: "Matutino" | "Vespertino";
  available: boolean;
}

export interface Helpline {
  id: string;
  name: string;
  number: string;
  telHref: string;
  availability: string;
  scope: string;
  description: string;
  isEmergency?: boolean;
}

export interface EmotionGuide {
  id: string;
  title: string;
  kicker: string;
  whatItIs: string;
  bodySignals: string[];
  immediateSteps: string[];
  whenToSeekPsychologist: string;
}

export interface SurveyCounts {
  si: number;
  no: number;
  poco: number;
}

export interface SurveyData {
  before: Record<string, SurveyCounts>;
  after: Record<string, SurveyCounts>;
}
