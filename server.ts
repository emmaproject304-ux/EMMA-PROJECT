import express from "express";
import path from "path";
import { createApiApp } from "./lib/apiApp.js";

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = createApiApp();

  // Vite dev middleware or static dist serving
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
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
