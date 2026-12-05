export function extractErrorMessage(errorField: unknown, fallback: string): string {
  if (typeof errorField === "string") {
    const trimmed = errorField.trim();
    return trimmed && trimmed !== "[object Object]" ? trimmed : fallback;
  }

  if (errorField && typeof errorField === "object") {
    const record = errorField as Record<string, unknown>;
    const nested =
      typeof record.message === "string"
        ? record.message.trim()
        : typeof record.error === "string"
        ? record.error.trim()
        : "";
    if (nested && nested !== "[object Object]") {
      if (nested.toLowerCase().includes("server error has occurred")) {
        return fallback;
      }
      return nested;
    }
  }

  return fallback;
}

export async function fetchJson<T>(
  input: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data: T }> {
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const headers = new Headers(init?.headers);
    if (!headers.has("Accept")) {
      headers.set("Accept", "application/json");
    }

    const response = await fetch(input, {
      ...init,
      headers,
    });

    const rawText = await response.text();
    const trimmed = rawText.trim();
    const looksLikeHtml =
      trimmed.startsWith("<!doctype") ||
      trimmed.startsWith("<!DOCTYPE") ||
      trimmed.startsWith("<html") ||
      trimmed.startsWith("<");

    // If the server/proxy returned a warm-up HTML page or transient 502/503/504, retry once
    if (
      attempt < maxAttempts &&
      (looksLikeHtml || response.status === 502 || response.status === 503 || response.status === 504)
    ) {
      await new Promise((resolve) => window.setTimeout(resolve, 1200));
      continue;
    }

    if (!trimmed) {
      if (!response.ok) {
        throw new Error(`El servidor respondió con estado ${response.status} sin contenido.`);
      }
      return { ok: response.ok, status: response.status, data: {} as T };
    }

    if (looksLikeHtml) {
      throw new Error(
        "El servicio de chat se está iniciando en el servidor. Intenta enviar tu mensaje nuevamente en unos segundos."
      );
    }

    try {
      const parsed = JSON.parse(trimmed) as T;
      return { ok: response.ok, status: response.status, data: parsed };
    } catch {
      throw new Error(
        `La respuesta del servidor no tiene formato JSON válido (código ${response.status}).`
      );
    }
  }

  throw new Error("No se pudo obtener una respuesta válida del servidor.");
}
