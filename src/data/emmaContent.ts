import type { EmotionGuide, Helpline } from "../types";

export const EMMA_ACRONYM = [
  {
    letter: "E",
    title: "Escucha activa",
    description:
      "Un espacio digital sin juicios donde puedes expresar lo que sientes a cualquier hora del día.",
  },
  {
    letter: "M",
    title: "Manos extendidas",
    description:
      "Primeros auxilios emocionales prácticos y acompañamiento cercano para momentos de sobrecarga.",
  },
  {
    letter: "M",
    title: "Mensaje de bienestar",
    description:
      "Información clara, respetuosa y validada para comprender tus emociones y cuidar tu salud mental.",
  },
  {
    letter: "A",
    title: "Acompañamiento",
    description:
      "Orientación oportuna para conectarte con la psicóloga del CBTIS 304 o líneas profesionales 24/7.",
  },
] as const;

export const HELPLINES: Helpline[] = [
  {
    id: "linea-vida",
    name: "Línea de la Vida (CONASAMA)",
    number: "800 911 2000",
    telHref: "tel:8009112000",
    availability: "24 horas · 365 días · Gratuita",
    scope: "Atención psicológica nacional",
    description:
      "Apoyo emocional confidencial por especialistas en salud mental, ansiedad, depresión y prevención de crisis.",
    isEmergency: true,
  },
  {
    id: "emergencias-911",
    name: "Emergencias Nacionales",
    number: "911",
    telHref: "tel:911",
    availability: "24 horas · Respuesta inmediata",
    scope: "Riesgo físico o emergencia aguda",
    description:
      "Comunícate de inmediato si tú o alguien cercano está en peligro físico o atraviesa una crisis de riesgo vital.",
    isEmergency: true,
  },
  {
    id: "saptel",
    name: "SAPTEL — Intervención en Crisis",
    number: "55 5259 8121",
    telHref: "tel:5552598121",
    availability: "24 horas · Gratuita y confidencial",
    scope: "Consejo psicológico",
    description:
      "Sistema Nacional de Apoyo Psicológico por teléfono atendido por psicólogos capacitados en contención.",
  },
  {
    id: "consejo-ciudadano",
    name: "Línea de Seguridad y Chat de Confianza",
    number: "55 5533 5533",
    telHref: "tel:5555335533",
    availability: "24 horas · Llamada y WhatsApp",
    scope: "Contención y orientación juvenil",
    description:
      "Atención psicológica y jurídica gratuita para jóvenes ante situaciones de violencia, acoso escolar o crisis.",
  },
  {
    id: "locatel-psico",
    name: "Línea de Apoyo Psicológico (Locatel)",
    number: "55 5658 1111",
    telHref: "tel:5556581111",
    availability: "24 horas · Gratuita",
    scope: "Orientación emocional",
    description:
      "Primeros auxilios psicológicos, escucha activa y canalización a centros de salud especializados.",
  },
  {
    id: "teleton-jovenes",
    name: "Línea de Apoyo Emocional Teletón",
    number: "800 835 3866",
    telHref: "tel:8008353866",
    availability: "Lunes a viernes · 09:00 a 17:00 h",
    scope: "Orientación para adolescentes y familias",
    description:
      "Acompañamiento psicológico gratuito enfocado en adolescentes, manejo del estrés y bienestar familiar.",
  },
];

export const EMOTION_GUIDES: EmotionGuide[] = [
  {
    id: "ansiedad",
    title: "Ansiedad y nerviosismo",
    kicker: "Alerta anticipatoria",
    whatItIs:
      "Es una respuesta natural de tu cuerpo cuando percibe una amenaza o presión futura, como exámenes, exposiciones o incertidumbre personal.",
    bodySignals: [
      "Latidos acelerados o sensación de opresión en el pecho",
      "Respiración corta, sudoración en manos o tensión en hombros",
      "Pensamientos acelerados que repiten escenarios negativos",
    ],
    immediateSteps: [
      "Realiza 4 ciclos de respiración 4-7-8 para activar el sistema de calma",
      "Aplica la técnica de anclaje 5-4-3-2-1 enfocándote en objetos reales del salón",
      "Toma agua fresca y suelta los hombros hacia abajo durante 15 segundos",
    ],
    whenToSeekPsychologist:
      "Si la ansiedad interrumpe tu sueño varios días seguidos, te impide entrar a clases o provoca ataques de pánico frecuentes.",
  },
  {
    id: "estres-academico",
    title: "Estrés y sobrecarga escolar",
    kicker: "Presión académica",
    whatItIs:
      "Aparece cuando sientes que las tareas, proyectos, evaluaciones o expectativas superan el tiempo y energía que tienes disponibles.",
    bodySignals: [
      "Dolor de cabeza o cuello rígido al final de la jornada",
      "Dificultad para concentrarte, leer o recordar lo estudiado",
      "Sensación de bloqueo frente a pendientes que se acumulan",
    ],
    immediateSteps: [
      "Divide un pendiente grande en una sola acción de 10 minutos",
      "Aléjate de pantallas 5 minutos y estira brazos y espalda",
      "Comunica con honestidad a tu docente o tutor si necesitas aclarar una entrega",
    ],
    whenToSeekPsychologist:
      "Si sientes agotamiento extremo constante, desmotivación persistente o ideas de abandonar tus estudios.",
  },
  {
    id: "tristeza",
    title: "Tristeza, desánimo o soledad",
    kicker: "Retiro emocional",
    whatItIs:
      "Es una emoción válida que nos señala pérdida, cansancio afectivo o la necesidad de ser escuchados y cuidados con respeto.",
    bodySignals: [
      "Baja energía física, pesadez o ganas de aislarte en los descansos",
      "Ganas de llorar sin motivo claro o sensibilidad elevada",
      "Pérdida de interés por actividades que normalmente disfrutas",
    ],
    immediateSteps: [
      "No te juzgues por sentirte así; hablarlo de forma anónima en EMMA ya es un paso",
      "Busca luz natural, camina unos minutos por un espacio abierto del plantel",
      "Escribe lo que te pesa en el espacio de desahogo o acércate a una amistad segura",
    ],
    whenToSeekPsychologist:
      "Si la tristeza dura más de dos semanas, afecta tu alimentación o aparece cualquier pensamiento de hacerte daño.",
  },
  {
    id: "enojo",
    title: "Enojo y frustración",
    kicker: "Límite sobrepasado",
    whatItIs:
      "Surge cuando percibes una injusticia, falta de respeto o impedimento. Sentir enojo no es malo; lo importante es canalizarlo sin herirte ni herir a otros.",
    bodySignals: [
      "Calor en el rostro, mandíbula apretada o puños cerrados",
      "Impulso de responder rápido o alejarte de golpe",
      "Tensión muscular alta y voz acelerada",
    ],
    immediateSteps: [
      "Pausa 60 segundos antes de responder un mensaje o hablar en persona",
      "Exhala largo por la boca tres veces seguidas soltando la mandíbula",
      "Nombra qué límite necesitas expresar con calma cuando baje la intensidad",
    ],
    whenToSeekPsychologist:
      "Si sientes que pierdes el control con frecuencia, hay conflictos en casa o vives situaciones de acoso escolar.",
  },
];

export const SURVEY_BEFORE_QUESTIONS = [
  {
    key: "sabes_pedir_cita",
    label: "¿Sabes cómo pedir una cita con la psicóloga escolar?",
  },
  {
    key: "comodo_pedir_ayuda",
    label: "¿Te sientes cómodo o cómoda al pedir ayuda cuando tienes un problema?",
  },
  {
    key: "cara_a_cara_ayuda",
    label: "¿Crees que hablar con alguien cara a cara te ayudará a sentirte mejor?",
  },
  {
    key: "espacio_seguro_app",
    label: "¿Te gustaría tener un espacio seguro donde expresar cómo te sientes, como una aplicación?",
  },
] as const;

export const SURVEY_AFTER_QUESTIONS = [
  {
    key: "sabes_pedir_ahora",
    label: "¿Ahora sabes cómo pedir ayuda a la psicóloga de la escuela?",
  },
  {
    key: "emma_te_ayudo",
    label: "¿Crees que la asistente EMMA te ayudó como lo esperabas?",
  },
  {
    key: "mas_informacion_bienestar",
    label: "¿Sientes que tienes más información y comprensión sobre el bienestar emocional por parte de EMMA?",
  },
  {
    key: "proyectos_utiles",
    label: "¿Consideras que proyectos como este son útiles para los estudiantes?",
  },
] as const;

export const APPOINTMENT_CATEGORIES = [
  "Ansiedad y estrés académico",
  "Tristeza, desánimo o aislamiento",
  "Situación familiar o personal",
  "Conflicto con compañeros o acoso escolar",
  "Manejo de emociones e impulsos",
  "Orientación y acompañamiento general",
] as const;

export const TEAM_CREDITS = [
  "Vanessa Lissette Hilario Gómez",
  "Victoria Guadalupe Zamora Mandujano",
  "Abril Zulema Gonzalez Perez",
  "Daniela Yahairi Altamirano Díaz",
  "Maria Xochitl Garcia Arreola",
  "Monserrat Reséndiz Mejía",
  "Sharon Sofia Garcia Montoya",
  "Carol Noemi Granados Vazquez",
  "Apoyo al proyecto: Alison Jade Terrazas Gil",
] as const;
