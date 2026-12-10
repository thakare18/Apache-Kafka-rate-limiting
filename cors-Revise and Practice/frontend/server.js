// Folder: frontend/ holds the page and browser-side JavaScript.
// This Node server serves those files over HTTP. Opening index.html as file:// is different.
import express from "express";
import { fileURLToPath } from "node:url";

export function createFrontend() {
  const app = express();
  // Same-origin example: the page can read data served by its own HTTP server.
  app.get("/local-data", (_req, res) =>
    res.json({ message: "Same-origin request succeeded." }),
  );
  // Resolve the folder relative to this file, not the terminal's current directory.
  app.use(express.static(fileURLToPath(new URL("./", import.meta.url))));
  return app;
}
