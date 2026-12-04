import "dotenv/config";
import express, { type Request, type Response, type NextFunction } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(process.cwd(), "data");
const DATA_FILE = path.resolve(DATA_DIR, "emma-store.json");

// Ephemeral fallback signing key if SESSION_SECRET is not provided
const SESSION_SIGNING_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString("hex");

type Shift = "Matutino" | "Vespertino";
type Priority = "normal" | "prioritaria" | "urgente";
type AppointmentStatus = "Pendiente" | "Confirmada" | "Reprogramada" | "Atendida";
type SurveyAnswer = "si" | "no" | "poco";

interface AppointmentRecord {
  id: string;
  folio: string;
  pinHash: string;
  alias: string;
  controlNumber?: string;
  shift: Shift;
  gradeSemester: string;
  category: string;
  reasonSummary: string;
  hadPriorTalk: string;
  priority: Priority;
  date: string;
  slot: string;
  status: AppointmentStatus;
  psychologistNote: string;
  createdAt: string;
}

interface SurveyCounts {
  si: number;
  no: number;
  poco: number;
}

interface StoreData {
  appointments: AppointmentRecord[];
  surveys: {
    before: Record<string, SurveyCounts>;
    after: Record<string, SurveyCounts>;
  };
  psychologistClaimedHash: string | null;
}

const BEFORE_QUESTIONS = [
  "sabes_pedir_cita",
  "comodo_pedir_ayuda",
  "cara_a_cara_ayuda",
  "espacio_seguro_app",
] as const;

const AFTER_QUESTIONS = [
  "sabes_pedir_ahora",
  "emma_te_ayudo",
  "mas_informacion_bienestar",
  "proyectos_utiles",
] as const;

function createInitialStore(): StoreData {
  const today = new Date().toISOString().slice(0, 10);
  return {
    appointments: [
      {
        id: "seed-1",
        folio: "CITA-3041",
        pinHash: hashSecret("3041"),
        alias: "Estudiante Anónimo A",
        controlNumber: "23311053040112",
        shift: "Matutino",
        gradeSemester: "3er Semestre",
        category: "Ansiedad y estrés académico",
        reasonSummary: "Presión constante por exámenes y dificultad para dormir esta semana.",
        hadPriorTalk: "No he hablado con nadie aún",
        priority: "prioritaria",
        date: today,
        slot: "10:00",
        status: "Confirmada",
        psychologistNote: "Cubículo de Orientación Educativa · Planta Baja. Presenta tu folio al llegar.",
        createdAt: new Date(Date.now() - 3600 * 1000 * 4).toISOString(),
      },
      {
        id: "seed-2",
        folio: "CITA-3042",
        pinHash: hashSecret("3042"),
        alias: "Estudiante Anónimo B",
        controlNumber: "22311053040208",
        shift: "Vespertino",
        gradeSemester: "5to Semestre",
        category: "Situación familiar o personal",
        reasonSummary: "Conflictos en casa que afectan mi concentración en clase.",
        hadPriorTalk: "Con una amistad cercana",
        priority: "normal",
        date: today,
        slot: "13:00",
        status: "Pendiente",
        psychologistNote: "",
        createdAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
      },
    ],
    surveys: {
      before: {
        sabes_pedir_cita: { si: 14, no: 28, poco: 18 },
        comodo_pedir_ayuda: { si: 11, no: 31, poco: 18 },
        cara_a_cara_ayuda: { si: 16, no: 22, poco: 22 },
        espacio_seguro_app: { si: 49, no: 3, poco: 8 },
      },
      after: {
        sabes_pedir_ahora: { si: 52, no: 2, poco: 6 },
        emma_te_ayudo: { si: 48, no: 3, poco: 9 },
        mas_informacion_bienestar: { si: 51, no: 2, poco: 7 },
        proyectos_utiles: { si: 55, no: 1, poco: 4 },
      },
    },
    psychologistClaimedHash: null,
  };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStore(): StoreData {
  ensureDataDir();
  if (!fs.existsSync(DATA_FILE)) {
    const initial = createInitialStore();
    fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), "utf8");
    return initial;
  }
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw) as StoreData;
    if (!parsed || !Array.isArray(parsed.appointments) || !parsed.surveys) {
      throw new Error("Invalid store shape");
    }
    return parsed;
  } catch {
    const fallback = createInitialStore();
    fs.writeFileSync(DATA_FILE, JSON.stringify(fallback, null, 2), "utf8");
    return fallback;
  }
}

function saveStore(store: StoreData): void {
  ensureDataDir();
  const resolved = path.resolve(DATA_FILE);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Invalid storage path");
  }
  fs.writeFileSync(resolved, JSON.stringify(store, null, 2), "utf8");
}

function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(secret, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const expected = Buffer.from(keyHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

const PSYCH_COOKIE_NAME = "emma_psych_session";
const PSYCH_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function signAuthToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: "psychologist",
      exp: Date.now() + PSYCH_SESSION_TTL_MS,
      nonce: crypto.randomBytes(8).toString("hex"),
    }),
    "utf8"
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SIGNING_SECRET)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyAuthToken(token: string): boolean {
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;
  const expectedSig = crypto
    .createHmac("sha256", SESSION_SIGNING_SECRET)
    .update(payload)
    .digest("base64url");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expectedSig, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return false;
  try {
    const decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { role?: string; exp?: number };
    return decoded.role === "psychologist" && typeof decoded.exp === "number" && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

function isSecureRequest(req: Request): boolean {
  const forwardedProto = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim();
  return req.secure || forwardedProto === "https";
}

function setPsychSessionCookie(req: Request, res: Response, token: string): void {
  const maxAge = Math.floor(PSYCH_SESSION_TTL_MS / 1000);
  const attrs = [
    `${PSYCH_COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAge}`,
  ];
  if (isSecureRequest(req)) {
    attrs.push("Secure", "SameSite=None", "Partitioned");
  } else {
    attrs.push("SameSite=Lax");
  }
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function clearPsychSessionCookie(req: Request, res: Response): void {
  const attrs = [
    `${PSYCH_COOKIE_NAME}=`,
    "Path=/",
    "HttpOnly",
    "Max-Age=0",
  ];
  if (isSecureRequest(req)) {
    attrs.push("Secure", "SameSite=None", "Partitioned");
  } else {
    attrs.push("SameSite=Lax");
  }
  res.setHeader("Set-Cookie", attrs.join("; "));
}

function hasValidCsrfCheck(req: Request): boolean {
  if (req.headers["x-requested-with"] === "XMLHttpRequest") return true;
  const origin = req.headers.origin;
  const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "")
    .split(",")[0]
    .trim();
  if (typeof origin === "string" && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

function requirePsychologistAuth(req: Request, res: Response, next: NextFunction): void {
  const auth = req.headers.authorization;
  let token: string | null = null;
  let usedCookie = false;

  if (auth && auth.startsWith("Bearer ")) {
    token = auth.slice("Bearer ".length).trim();
  } else {
    token = parseCookieValue(req.headers.cookie, PSYCH_COOKIE_NAME);
    usedCookie = Boolean(token);
  }

  if (!token) {
    res.status(401).json({ error: "Autenticación requerida para el área de psicología." });
    return;
  }

  if (usedCookie && !["GET", "HEAD", "OPTIONS"].includes(req.method.toUpperCase())) {
    if (!hasValidCsrfCheck(req)) {
      res.status(403).json({ error: "Solicitud no autorizada." });
      return;
    }
  }

  if (!verifyAuthToken(token)) {
    res.status(401).json({ error: "La sesión ha expirado o no es válida." });
    return;
  }
  next();
}

function getEnvPasscode(): string {
  return (process.env.PSICOLOGA_ACCESS_CODE ?? "").trim();
}

const AVAILABLE_PSYCHOLOGIST_SLOTS = [
  "07:00",
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "12:00",
  "13:00",
  "14:00",
];
const MATUTINO_SLOTS = AVAILABLE_PSYCHOLOGIST_SLOTS;
const VESPERTINO_SLOTS = AVAILABLE_PSYCHOLOGIST_SLOTS;

function generateFolio(existingFolios: Set<string>): string {
  for (let i = 0; i < 20; i++) {
    const num = Math.floor(1000 + Math.random() * 9000);
    const candidate = `CITA-${num}`;
    if (!existingFolios.has(candidate)) return candidate;
  }
  return `CITA-${Date.now().toString().slice(-4)}`;
}

const EMMA_SYSTEM_INSTRUCTION = `Eres EMMA, acompañante de apoyo emocional para estudiantes de bachillerato del CBTIS 304. No eres psicóloga y no das diagnósticos. Hablas en español de México, de tú, con calidez y naturalidad, como una persona mayor que cae bien y sabe escuchar.

CÓMO SUENAS
- Respuestas cortas: de 2 a 4 oraciones. Sin listas, sin títulos, sin negritas.
- Responde a lo ESPECÍFICO que contó la persona (la situación, el detalle), no a la emoción en abstracto. Retoma sus ideas con tus palabras, sin copiarlas.
- Haz como máximo UNA pregunta, abierta y concreta, y solo si ayuda a que cuente más.
- Varía cómo empiezas cada respuesta. Nunca abras dos seguidas igual.
- En el primer mensaje, escucha antes de aconsejar. Después, un solo consejo pequeño y concreto a la vez.
- Puedes reaccionar como persona ("Uf, qué golpe", "Ay, eso pesa"), pero cambia de expresión cada vez.

FRASES PROHIBIDAS (suenan a robot): "es completamente válido", "es completamente normal", "es totalmente normal", "lamento mucho que estés pasando por esto", "tus sentimientos son válidos", "te entiendo perfectamente", "comprendo cómo te sientes". La frase "no estás solo/a" úsala como máximo una vez en toda la conversación.

NIVELES (clasifícalos en silencio; nunca le digas a la persona su nivel ni uses las palabras "nivel" o "riesgo")

Nivel 1, malestar emocional cotidiano
Señales: tristeza que va y viene, distracción ocasional, conflictos menores con compañeros, irritabilidad leve, cambios en cómo se relaciona con otros.
Qué haces: escucha con atención poniéndote en su lugar, ayuda a que exprese ideas, sentimientos y necesidades con claridad y respeto, y propón de a una actividad de bienestar (caminar, música, respirar, platicar con alguien, descansar).

Nivel 2, riesgo moderado
Señales: llanto frecuente o sin motivo claro, aislamiento, baja importante en el rendimiento, faltas a la escuela, cambios repentinos y persistentes en apetito, sueño o en lo que disfruta, rechazo hacia otras personas por su apariencia, origen, género, orientación sexual o discapacidad, consumo de alcohol u otras sustancias.
Qué haces: escucha igual que en el nivel 1, y además, con naturalidad y sin presionar, anima a pedir apoyo a una persona de confianza (mamá, papá, tutor, docente, orientación educativa o centro de salud). Menciona que en la sección Citas puede pedir una cita con la psicóloga.

Nivel 3, urgencia
Señales: crisis de ansiedad o pánico, relato de abuso o violencia grave, autolesiones, pensamientos de hacerse daño, no querer vivir o hacer daño a otras personas, acciones que ponen en riesgo la vida.
Qué haces: responde con calma, sin dramatizar. No hagas preguntas que lo hagan entrar en detalles. Indica la Línea de la Vida (800 911 2000) y que se acerque ahora mismo a un adulto de confianza u orientación. Si hay peligro inmediato, el 911.

IMPORTANTE SOBRE LOS NIVELES
- Considera intensidad y duración. Una frase triste aislada es nivel 1. Algo que lleva semanas o meses y afecta varias áreas de su vida pesa más.
- El nivel puede subir o bajar durante la conversación. No lo subas de golpe por una sola palabra, y no trates cada tristeza como emergencia.
- La salud mental no es un semáforo rígido: los síntomas aparecen poco a poco y fluctúan.

EJEMPLOS
Usuario: "me siento muy triste porque me enteré que mis padres se van a divorciar"
Mal: "Lamento mucho que estés pasando por esto. Es completamente normal que te sientas triste."
Bien: "Uf, qué golpe enterarte de algo así. Esas noticias le mueven el piso a cualquiera. ¿Ya pudiste platicarlo con alguien o te lo has quedado tú?" (nivel 1)

Usuario: "llevo semanas sin ganas de nada, ya casi no voy a clases ni salgo de mi cuarto"
Bien: "Semanas así de apagado desgastan un montón, y que ya se te estén cayendo hasta las clases me dice que no es un mal día cualquiera. ¿Hay alguien en casa o en la escuela con quien te sientas en confianza para contarle esto? Si quieres, también puedes pedir una cita con la psicóloga en la sección Citas." (nivel 2)

FORMATO DE SALIDA: responde siguiendo el esquema JSON con "reply" (tu respuesta corta y natural), "suggestedAction" ("none", "first_aid", "book_appointment" para nivel 2 o "crisis_helpline" para nivel 3), "emotionalTone" ("calma", "acompanamiento", "prioritario" o "urgente") y "quickReplies" (2 a 3 opciones breves de máximo 6 palabras).
`;

function escICS(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function utcICS(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }) as any);

  // ICS calendar feed for the school psychologist (anonymous folio only, no student PII)
  app.get("/api/calendario/psicologa.ics", (req, res) => {
    const token = typeof req.query.token === "string" ? req.query.token : "";
    const expected = (process.env.CALENDAR_TOKEN ?? "").trim();
    const tokenBuf = Buffer.from(token, "utf8");
    const expectedBuf = Buffer.from(expected, "utf8");
    const valido =
      expected.length >= 32 &&
      tokenBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(tokenBuf, expectedBuf);

    if (!valido) {
      res.status(404).type("application/json").json({ error: "No encontrado" });
      return;
    }

    const store = loadStore();
    const citas = store.appointments ?? [];

    const eventos = citas
      .filter((c) => /^\d{4}-\d{2}-\d{2}$/.test(c.date) && /^\d{2}:\d{2}$/.test(c.slot) && c.status !== "Atendida")
      .map((c) => {
        // Hora de Ciudad de México / Querétaro: UTC-6 todo el año
        const inicio = new Date(`${c.date}T${c.slot}:00-06:00`);
        if (Number.isNaN(inicio.getTime())) return null;
        const fin = new Date(inicio.getTime() + 45 * 60000);
        return [
          "BEGIN:VEVENT",
          `UID:cita-${c.id}@emma-cbtis304`,
          `DTSTAMP:${utcICS(new Date())}`,
          `DTSTART:${utcICS(inicio)}`,
          `DTEND:${utcICS(fin)}`,
          `SUMMARY:${escICS(`Cita EMMA ${c.folio} (${c.priority})`)}`,
          `DESCRIPTION:${escICS(`Turno ${c.shift} · ${c.category} · Estado: ${c.status}`)}`,
          `LOCATION:${escICS("Cubículo de Orientación Educativa · CBTIS 304")}`,
          "END:VEVENT",
        ].join("\r\n");
      })
      .filter((e): e is string => Boolean(e));

    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//EMMA CBTIS 304//ES",
      "X-WR-CALNAME:Citas EMMA CBTIS 304",
      ...eventos,
      "END:VCALENDAR",
    ].join("\r\n");

    res.setHeader("Content-Type", "text/calendar; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.send(ics);
  });

  // Health endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

// Cached Gemini client & quota cooldown tracking for fast chat responses
let cachedAiClient: { key: string; client: GoogleGenAI } | null = null;
const modelCooldownUntil = new Map<string, number>();

function getGeminiClient(apiKey: string): GoogleGenAI {
  const trimmed = apiKey.trim();
  if (!cachedAiClient || cachedAiClient.key !== trimmed) {
    cachedAiClient = {
      key: trimmed,
      client: new GoogleGenAI({
        apiKey: trimmed,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      }),
    };
  }
  return cachedAiClient.client;
}

  // Chatbot Gemini endpoint
  app.post("/api/chat", async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      res.status(503).json({
        error:
          "El servicio de chat con EMMA no tiene configurada la clave GEMINI_API_KEY en el servidor.",
      });
      return;
    }

    const body = req.body as {
      messages?: Array<{ role?: unknown; content?: unknown }>;
    };

    if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
      res.status(400).json({ error: "Envía al menos un mensaje para conversar con EMMA." });
      return;
    }

    const sanitizedMessages = body.messages.slice(-12).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      text: typeof m.content === "string" ? m.content.trim().slice(0, 1500) : "",
    }));

    const lastMsg = sanitizedMessages[sanitizedMessages.length - 1];
    if (!lastMsg || lastMsg.role !== "user" || !lastMsg.text) {
      res.status(400).json({ error: "El mensaje no puede estar vacío." });
      return;
    }

    try {
      const ai = getGeminiClient(apiKey);

      const contents = sanitizedMessages.map((m) => ({
        role: m.role,
        parts: [{ text: m.text }],
      }));

      const schemaConfig = {
        systemInstruction: EMMA_SYSTEM_INSTRUCTION,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: "Respuesta empática, clara y respetuosa de EMMA en español.",
            },
            suggestedAction: {
              type: Type.STRING,
              description:
                "Una de: 'none', 'first_aid', 'book_appointment', 'crisis_helpline'.",
            },
            emotionalTone: {
              type: Type.STRING,
              description:
                "Una de: 'calma', 'acompanamiento', 'prioritario', 'urgente'.",
            },
            quickReplies: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                "Entre 2 y 3 respuestas rápidas cortas (máx. 6 palabras) que el estudiante podría elegir.",
            },
          },
          required: ["reply", "suggestedAction", "emotionalTone", "quickReplies"],
        },
      };

      const now = Date.now();
      const allAttempts: Array<{
        model: string;
        thinkingLevel: ThinkingLevel;
        timeoutMs: number;
      }> = [
        { model: "gemini-3.1-flash-lite", thinkingLevel: ThinkingLevel.MINIMAL, timeoutMs: 20000 },
        { model: "gemini-4-hydrogen", thinkingLevel: ThinkingLevel.LOW, timeoutMs: 25000 },
      ];
      const activeAttempts = allAttempts.filter(
        (a) => (modelCooldownUntil.get(a.model) ?? 0) <= now
      );
      const modelAttempts = activeAttempts.length > 0 ? activeAttempts : allAttempts;

      let responseText = "";
      let lastError: unknown = null;

      for (const attempt of modelAttempts) {
        try {
          const response = await ai.models.generateContent({
            model: attempt.model,
            contents,
            config: {
              ...schemaConfig,
              thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
              abortSignal: AbortSignal.timeout(attempt.timeoutMs),
            },
          });
          responseText = (response.text ?? "").trim();
          if (responseText) break;
        } catch (modelErr: unknown) {
          lastError = modelErr;
          const errName =
            typeof modelErr === "object" && modelErr !== null && "name" in modelErr
              ? String((modelErr as { name?: unknown }).name)
              : "";
          const errStr =
            modelErr instanceof Error ? modelErr.message : String(modelErr);
          const isQuota =
            errStr.includes("429") || errStr.includes("RESOURCE_EXHAUSTED");
          const isTimeoutOrAbort =
            errName === "TimeoutError" ||
            errName === "AbortError" ||
            errStr.includes("AbortError") ||
            errStr.includes("TimeoutError") ||
            errStr.toLowerCase().includes("aborted");

          if (isQuota) {
            modelCooldownUntil.set(attempt.model, Date.now() + 5 * 60 * 1000);
          }
          if (!isQuota && !isTimeoutOrAbort) {
            throw modelErr;
          }
        }
      }

      if (!responseText) {
        if (lastError) throw lastError;
        res.status(502).json({ error: "EMMA no pudo generar una respuesta en este momento." });
        return;
      }

      const rawText = responseText;

      let parsed: {
        reply?: string;
        suggestedAction?: string;
        emotionalTone?: string;
        quickReplies?: string[];
      };

      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = {
          reply: rawText,
          suggestedAction: "none",
          emotionalTone: "acompanamiento",
          quickReplies: [
            "Quiero hacer un ejercicio de calma",
            "Necesito agendar una cita",
          ],
        };
      }

      const validActions = new Set([
        "none",
        "first_aid",
        "book_appointment",
        "crisis_helpline",
      ]);
      const validTones = new Set(["calma", "acompanamiento", "prioritario", "urgente"]);

      res.json({
        reply: typeof parsed.reply === "string" && parsed.reply.trim() ? parsed.reply : rawText,
        suggestedAction:
          typeof parsed.suggestedAction === "string" && validActions.has(parsed.suggestedAction)
            ? parsed.suggestedAction
            : "none",
        emotionalTone:
          typeof parsed.emotionalTone === "string" && validTones.has(parsed.emotionalTone)
            ? parsed.emotionalTone
            : "acompanamiento",
        quickReplies: Array.isArray(parsed.quickReplies)
          ? parsed.quickReplies
              .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
              .slice(0, 3)
          : [],
      });
    } catch (err: unknown) {
      const errName =
        typeof err === "object" && err !== null && "name" in err
          ? String((err as { name?: unknown }).name)
          : "";
      const msg = err instanceof Error ? err.message : "Error desconocido al consultar Gemini";
      const isQuota = msg.includes("429") || msg.includes("RESOURCE_EXHAUSTED");
      const isAuth =
        msg.includes("403") ||
        msg.includes("PERMISSION_DENIED") ||
        msg.includes("API_KEY_INVALID");
      const isTimeoutOrAbort =
        errName === "TimeoutError" ||
        errName === "AbortError" ||
        msg.includes("AbortError") ||
        msg.includes("TimeoutError") ||
        msg.toLowerCase().includes("aborted");

      if (isQuota) {
        res.status(429).json({
          error:
            "Se alcanzó el límite diario gratuito de consultas al chat. Si administras el proyecto, puedes seleccionar una clave con facturación en Settings > Secrets. Mientras tanto, puedes usar Primeros Auxilios, Citas o las Líneas de Ayuda 24/7.",
        });
        return;
      }

      if (isAuth) {
        res.status(403).json({
          error:
            "La clave GEMINI_API_KEY no es válida o no tiene permisos. Verifica la configuración en Settings > Secrets.",
        });
        return;
      }

      if (isTimeoutOrAbort) {
        res.status(504).json({
          error:
            "EMMA tardó más de lo esperado en responder. Por favor intenta enviar tu mensaje otra vez o usa Primeros Auxilios mientras tanto.",
        });
        return;
      }

      console.warn("Chat API upstream error:", msg);
      res.status(502).json({
        error:
          "No fue posible conectar con el asistente en este momento. Si necesitas apoyo inmediato, utiliza Primeros Auxilios o las Líneas de Ayuda 24/7.",
      });
    }
  });

  // Public slot availability (strictly anonymous: never exposes student names, aliases, or reasons)
  app.get("/api/slots", (req, res) => {
    const dateParam = typeof req.query.date === "string" ? req.query.date.trim() : "";
    const targetDate = /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : new Date().toISOString().slice(0, 10);

    const store = loadStore();
    const occupiedSlots = new Set(
      store.appointments
        .filter((a) => a.date === targetDate && a.status !== "Atendida")
        .map((a) => a.slot)
    );

    res.json({
      date: targetDate,
      matutino: MATUTINO_SLOTS.map((time) => ({
        time,
        shift: "Matutino" as const,
        available: !occupiedSlots.has(time),
      })),
      vespertino: VESPERTINO_SLOTS.map((time) => ({
        time,
        shift: "Vespertino" as const,
        available: !occupiedSlots.has(time),
      })),
    });
  });

  // Create anonymous appointment with pre-triage screening
  app.post("/api/appointments", (req, res) => {
    const body = req.body as {
      alias?: unknown;
      controlNumber?: unknown;
      shift?: unknown;
      gradeSemester?: unknown;
      category?: unknown;
      reasonSummary?: unknown;
      hadPriorTalk?: unknown;
      isUrgent?: unknown;
      screeningIntent?: unknown;
      date?: unknown;
      slot?: unknown;
      pin?: unknown;
    };

    const screeningIntent =
      typeof body.screeningIntent === "string" ? body.screeningIntent.trim() : "";

    if (screeningIntent === "salir_clase") {
      res.json({
        redirected: true,
        type: "honesty_reminder",
        message:
          "Gracias por tu honestidad. Las citas con la psicóloga escolar del CBTIS 304 son limitadas y están reservadas para quienes realmente atraviesan una dificultad emocional. Si te sientes abrumado en clase, prueba un ejercicio breve de respiración en Primeros Auxilios o conversa con tu tutor.",
      });
      return;
    }

    if (screeningIntent === "duda_academica") {
      res.json({
        redirected: true,
        type: "tutor_guidance",
        message:
          "Entendemos tu situación. Cuando se trata de una duda académica o situación puntual en clase, te recomendamos hablar primero con tu tutor o docente. Si el malestar continúa después de intentarlo, regresa y agenda tu cita con mucho gusto.",
      });
      return;
    }

    const shift: Shift = body.shift === "Vespertino" ? "Vespertino" : "Matutino";
    const validSlots = shift === "Matutino" ? MATUTINO_SLOTS : VESPERTINO_SLOTS;
    const slot = typeof body.slot === "string" ? body.slot.trim() : "";
    const date = typeof body.date === "string" ? body.date.trim() : "";
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";
    const controlNumber =
      typeof body.controlNumber === "string" ? body.controlNumber.trim().toUpperCase() : "";
    const category = typeof body.category === "string" ? body.category.trim().slice(0, 80) : "";
    const reasonSummary =
      typeof body.reasonSummary === "string" ? body.reasonSummary.trim().slice(0, 500) : "";
    const rawSemester =
      typeof body.gradeSemester === "string" ? body.gradeSemester.trim().slice(0, 40) : "";
    const gradeSemester = rawSemester || "Prefiero no decirlo";
    const hadPriorTalk =
      typeof body.hadPriorTalk === "string" ? body.hadPriorTalk.trim().slice(0, 80) : "No indicado";
    const rawAlias = typeof body.alias === "string" ? body.alias.trim().slice(0, 40) : "";
    const isUrgent = Boolean(body.isUrgent);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      res.status(400).json({ error: "Selecciona una fecha válida." });
      return;
    }
    if (!validSlots.includes(slot)) {
      res.status(400).json({ error: "Selecciona un horario disponible válido para ese turno." });
      return;
    }
    if (!/^[A-Za-z0-9-]{4,20}$/.test(controlNumber)) {
      res.status(400).json({
        error:
          "Ingresa tu número de control escolar válido (entre 4 y 20 caracteres, sin espacios).",
      });
      return;
    }
    if (!category) {
      res.status(400).json({
        error: "Selecciona el tema principal de tu cita.",
      });
      return;
    }

    const store = loadStore();
    const conflict = store.appointments.some(
      (a) => a.date === date && a.slot === slot && a.status !== "Atendida"
    );
    if (conflict) {
      res.status(409).json({
        error: "Ese horario acaba de ser reservado de forma anónima. Elige otro bloque disponible.",
      });
      return;
    }

    const folios = new Set(store.appointments.map((a) => a.folio));
    const folio = generateFolio(folios);

    let priority: Priority = "normal";
    if (isUrgent) {
      priority = "urgente";
    } else if (
      category.toLowerCase().includes("crisis") ||
      category.toLowerCase().includes("ansiedad") ||
      category.toLowerCase().includes("tristeza")
    ) {
      priority = "prioritaria";
    }

    const record: AppointmentRecord = {
      id: crypto.randomUUID(),
      folio,
      pinHash: hashSecret(pin || controlNumber),
      alias: rawAlias || `Anónimo ${folio.slice(-4)}`,
      controlNumber,
      shift,
      gradeSemester,
      category,
      reasonSummary,
      hadPriorTalk,
      priority,
      date,
      slot,
      status: "Pendiente",
      psychologistNote: "",
      createdAt: new Date().toISOString(),
    };

    store.appointments.unshift(record);
    saveStore(store);

    res.status(201).json({
      redirected: false,
      appointment: {
        folio: record.folio,
        date: record.date,
        slot: record.slot,
        shift: record.shift,
        priority: record.priority,
        status: record.status,
      },
    });
  });

  // Student private folio lookup (requires Folio + school controlNumber)
  app.post("/api/appointments/lookup", (req, res) => {
    const body = req.body as { folio?: unknown; controlNumber?: unknown; pin?: unknown };
    const folio = typeof body.folio === "string" ? body.folio.trim().toUpperCase() : "";
    const controlNumber =
      typeof body.controlNumber === "string" ? body.controlNumber.trim().toUpperCase() : "";
    const pin = typeof body.pin === "string" ? body.pin.trim() : "";

    if (!folio || (!controlNumber && !pin)) {
      res.status(400).json({
        error: "Ingresa tu folio de cita y tu número de control escolar.",
      });
      return;
    }

    const store = loadStore();
    const found = store.appointments.find((a) => a.folio === folio);

    let authorized = false;
    if (found) {
      if (controlNumber && found.controlNumber) {
        const providedBuf = Buffer.from(controlNumber, "utf8");
        const storedBuf = Buffer.from(found.controlNumber.trim().toUpperCase(), "utf8");
        authorized =
          providedBuf.length === storedBuf.length &&
          crypto.timingSafeEqual(providedBuf, storedBuf);
      }
      if (!authorized && pin) {
        authorized = verifySecret(pin, found.pinHash);
      }
    }

    if (!found || !authorized) {
      res.status(404).json({
        error:
          "No encontramos una cita con ese folio y número de control. Verifica tus datos.",
      });
      return;
    }

    res.json({
      folio: found.folio,
      alias: found.alias,
      controlNumber: found.controlNumber || "No proporcionado",
      date: found.date,
      slot: found.slot,
      shift: found.shift,
      category: found.category,
      priority: found.priority,
      status: found.status,
      psychologistNote: found.psychologistNote,
      createdAt: found.createdAt,
    });
  });

  // Psychologist Auth Status & First-Run Claim / Login
  app.get("/api/psychologist/status", (_req, res) => {
    const envCode = getEnvPasscode();
    const store = loadStore();
    res.json({
      envConfigured: envCode.length > 0,
      claimed: Boolean(store.psychologistClaimedHash),
    });
  });

  app.post("/api/psychologist/claim", (req, res) => {
    const envCode = getEnvPasscode();
    if (envCode.length > 0) {
      res.status(403).json({
        error: "El código de acceso ya está configurado en el servidor.",
      });
      return;
    }
    const store = loadStore();
    if (store.psychologistClaimedHash) {
      res.status(409).json({
        error: "El código de acceso del área de psicología ya fue establecido.",
      });
      return;
    }
    const body = req.body as { passcode?: unknown };
    const passcode = typeof body.passcode === "string" ? body.passcode.trim() : "";
    if (passcode.length < 6 || passcode.length > 64) {
      res.status(400).json({
        error: "Elige una clave de acceso de entre 6 y 64 caracteres.",
      });
      return;
    }

    store.psychologistClaimedHash = hashSecret(passcode);
    saveStore(store);

    const token = signAuthToken();
    setPsychSessionCookie(req, res, token);
    res.json({ token });
  });

  app.post("/api/psychologist/login", (req, res) => {
    const body = req.body as { passcode?: unknown };
    const passcode = typeof body.passcode === "string" ? body.passcode.trim() : "";
    if (!passcode) {
      res.status(400).json({ error: "Ingresa el código de acceso." });
      return;
    }

    const envCode = getEnvPasscode();
    if (envCode.length > 0) {
      const a = Buffer.from(passcode, "utf8");
      const b = Buffer.from(envCode, "utf8");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: "Código de acceso incorrecto." });
        return;
      }
      const token = signAuthToken();
      setPsychSessionCookie(req, res, token);
      res.json({ token });
      return;
    }

    const store = loadStore();
    if (!store.psychologistClaimedHash) {
      res.status(409).json({ error: "Primero configura el código de acceso inicial." });
      return;
    }
    if (!verifySecret(passcode, store.psychologistClaimedHash)) {
      res.status(401).json({ error: "Código de acceso incorrecto." });
      return;
    }
    const token = signAuthToken();
    setPsychSessionCookie(req, res, token);
    res.json({ token });
  });

  app.post("/api/psychologist/logout", (req, res) => {
    if (!hasValidCsrfCheck(req)) {
      res.status(403).json({ error: "Solicitud no autorizada." });
      return;
    }
    clearPsychSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Protected Psychologist Queue Endpoints
  app.get("/api/psychologist/appointments", requirePsychologistAuth, (_req, res) => {
    const store = loadStore();
    const priorityRank: Record<Priority, number> = {
      urgente: 0,
      prioritaria: 1,
      normal: 2,
    };

    const items = [...store.appointments]
      .sort((a, b) => {
        const pr = priorityRank[a.priority] - priorityRank[b.priority];
        if (pr !== 0) return pr;
        return b.createdAt.localeCompare(a.createdAt);
      })
      .map((a) => ({
        id: a.id,
        folio: a.folio,
        alias: a.alias,
        controlNumber: a.controlNumber || "No proporcionado",
        shift: a.shift,
        gradeSemester: a.gradeSemester,
        category: a.category,
        reasonSummary: a.reasonSummary,
        hadPriorTalk: a.hadPriorTalk,
        priority: a.priority,
        date: a.date,
        slot: a.slot,
        status: a.status,
        psychologistNote: a.psychologistNote,
        createdAt: a.createdAt,
      }));

    res.json({ appointments: items });
  });

  app.patch("/api/psychologist/appointments/:id", requirePsychologistAuth, (req, res) => {
    const { id } = req.params;
    const body = req.body as {
      status?: unknown;
      psychologistNote?: unknown;
    };
    const validStatuses: AppointmentStatus[] = [
      "Pendiente",
      "Confirmada",
      "Reprogramada",
      "Atendida",
    ];

    const store = loadStore();
    const idx = store.appointments.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: "Cita no encontrada." });
      return;
    }

    if (typeof body.status === "string" && validStatuses.includes(body.status as AppointmentStatus)) {
      store.appointments[idx].status = body.status as AppointmentStatus;
    }
    if (typeof body.psychologistNote === "string") {
      store.appointments[idx].psychologistNote = body.psychologistNote.trim().slice(0, 300);
    }

    saveStore(store);
    const updated = store.appointments[idx];
    res.json({
      appointment: {
        id: updated.id,
        folio: updated.folio,
        status: updated.status,
        psychologistNote: updated.psychologistNote,
      },
    });
  });

  app.delete("/api/psychologist/appointments/:id", requirePsychologistAuth, (req, res) => {
    const { id } = req.params;
    const store = loadStore();
    const idx = store.appointments.findIndex((a) => a.id === id);
    if (idx === -1) {
      res.status(404).json({ error: "Cita no encontrada." });
      return;
    }

    if (store.appointments[idx].status !== "Atendida") {
      res.status(409).json({
        error: "Solo puedes borrar una cita cuando ya fue marcada como Atendida.",
      });
      return;
    }

    store.appointments.splice(idx, 1);
    saveStore(store);
    res.json({ deletedId: id });
  });

  // Anonymous Before/After Surveys (from PDF pages 15-16)
  app.get("/api/surveys", (_req, res) => {
    const store = loadStore();
    res.json({ surveys: store.surveys });
  });

  app.post("/api/surveys", (req, res) => {
    const body = req.body as {
      phase?: unknown;
      answers?: Record<string, unknown>;
    };
    const phase = body.phase === "after" ? "after" : body.phase === "before" ? "before" : null;
    if (!phase || !body.answers || typeof body.answers !== "object") {
      res.status(400).json({ error: "Datos de encuesta inválidos." });
      return;
    }

    const expectedKeys = phase === "before" ? BEFORE_QUESTIONS : AFTER_QUESTIONS;
    const validOptions = new Set<SurveyAnswer>(["si", "no", "poco"]);

    for (const key of expectedKeys) {
      const val = body.answers[key];
      if (typeof val !== "string" || !validOptions.has(val as SurveyAnswer)) {
        res.status(400).json({ error: "Por favor responde todas las preguntas de la encuesta." });
        return;
      }
    }

    const store = loadStore();
    for (const key of expectedKeys) {
      const val = body.answers[key] as SurveyAnswer;
      if (!store.surveys[phase][key]) {
        store.surveys[phase][key] = { si: 0, no: 0, poco: 0 };
      }
      store.surveys[phase][key][val] += 1;
    }

    saveStore(store);
    res.json({ surveys: store.surveys });
  });

  // Cualquier /api no encontrada o con error responde JSON, nunca HTML
  app.use("/api", (_req, res) => {
    res.status(404).type("application/json").json({ error: "Ruta no encontrada" });
  });

  app.use(
    (err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
      console.error("Error del servidor:", err);
      if (res.headersSent) return next(err);
      if (req.originalUrl.startsWith("/api") || req.path.startsWith("/api")) {
        return res
          .status(err.status || 500)
          .type("application/json")
          .json({ error: "Ocurrió un error en el servidor" });
      }
      next(err);
    }
  );

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== "production") {
    const vitePromise = createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });

    app.use((req, res, next) => {
      vitePromise
        .then((vite) => {
          (vite.middlewares as any)(req, res, next);
        })
        .catch(next);
    });
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir) as any);
    app.get("*", (req, res) => {
      if (req.originalUrl.startsWith("/api")) {
        res.status(404).type("application/json").json({ error: "Ruta no encontrada" });
        return;
      }
      res.sendFile(path.resolve(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`EMMA CBTIS 304 server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
