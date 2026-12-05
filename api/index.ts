import type { IncomingMessage, ServerResponse } from "http";
import { createApiApp } from "../lib/apiApp.js";

const app = createApiApp();

export default function handler(
  req: IncomingMessage & { url?: string },
  res: ServerResponse
) {
  if (req.url) {
    try {
      const parsed = new URL(req.url, "http://localhost");
      const forwardedPath = parsed.searchParams.get("__path");
      if (forwardedPath !== null) {
        parsed.searchParams.delete("__path");
        const cleanSubpath = forwardedPath.replace(/^\/+/, "");
        const remainingQuery = parsed.searchParams.toString();
        req.url = `/api/${cleanSubpath}${remainingQuery ? `?${remainingQuery}` : ""}`;
      }
    } catch {
      // Preserve original req.url if URL parsing fails
    }
  }

  return app(req as any, res as any);
}
