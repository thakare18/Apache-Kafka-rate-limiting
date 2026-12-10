// Folder: backend/ contains the API that the browser calls on another port.
// Some routes are deliberately misconfigured so you can see actual CORS failures.
import express from "express";
import cors from "cors";
import { randomUUID } from "node:crypto";
import { manualCors } from "./manual-cors.js";

export function createBackend({ allowedOrigins, onRequest = () => {} }) {
  const app = express();
  app.disable("x-powered-by");

  app.use((req, res, next) => {
    // Record metadata before CORS, including OPTIONS requests that end in middleware.
    // Do not log cookies, credentials or request bodies here.
    onRequest({
      method: req.method,
      path: req.path,
      origin: req.get("Origin") ?? null,
    });
    res.set("X-Lab-Request-Id", randomUUID());
    next();
  });

  // The npm package applies the same allowlist idea as our manual example.
  const allowedCors = cors({
    origin(origin, callback) {
      // false means no CORS permission headers; it does not reject the HTTP request.
      callback(null, Boolean(origin && allowedOrigins.includes(origin)));
    },
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["X-Lab-Request-Id"],
    maxAge: 0,
  });

  // Register CORS before the parser/routes so their responses get the right headers.
  app.use("/api/manual", manualCors(allowedOrigins));
  app.use("/api/library", allowedCors);
  app.use(
    "/api/credentials",
    cors({
      origin(origin, callback) {
        callback(null, Boolean(origin && allowedOrigins.includes(origin)));
      },
      credentials: true,
      methods: ["GET", "POST", "OPTIONS"],
      allowedHeaders: ["Content-Type"],
      maxAge: 0,
    }),
  );

  // JSON bodies normally trigger preflight across origins because of their content type.
  app.use(express.json());
  // URL-encoded bodies can meet the conditions for a request without preflight.
  app.use(express.urlencoded({ extended: false }));

  const data = {
    message: "Hello from the Node.js API",
    topics: ["Origins", "Preflight", "Credentials"],
  };

  // No Access-Control-Allow-Origin: cross-origin browser JS cannot read this response.
  app.get("/api/no-cors", (_req, res) => res.json(data));
  // A simple POST can reach this handler even when its response is unreadable to JS.
  app.post("/api/no-cors", (req, res) =>
    res.json({ received: req.body, message: "The POST handler ran." }),
  );

  // Public, non-credentialed data can deliberately permit every browser origin.
  app.get(
    "/api/public",
    cors({ origin: "*", exposedHeaders: ["X-Lab-Request-Id"] }),
    (_req, res) => res.json(data),
  );

  // Both implementations return the same data so their header behavior is comparable.
  app.get("/api/manual", (_req, res) => res.json(data));
  app.post("/api/manual", (req, res) =>
    res.json({ received: req.body, message: "JSON POST accepted." }),
  );
  app.get("/api/library", (_req, res) => res.json(data));

  app.post("/api/credentials/login", (_req, res) => {
    // Deliberately simple cookie demonstration, NOT a real authentication system.
    // Same host + different port is cross-origin but still same-site in this lab.
    res.cookie("cors_lab_user", "demo", {
      httpOnly: true,
      sameSite: "lax",
      path: "/api/credentials",
    });
    res.json({
      message: "Demo cookie set. Now call /me with credentials: include.",
    });
  });
  app.get("/api/credentials/me", (req, res) => {
    // Cookies are HTTP request headers. Reading this one is enough for the demo only.
    const hasDemoCookie = (req.get("Cookie") ?? "")
      .split(";")
      .some((value) => value.trim() === "cors_lab_user=demo");
    if (!hasDemoCookie)
      return res.status(401).json({ message: "No demo cookie received." });
    res.json({ user: "Demo learner", message: "The browser sent the cookie." });
  });

  app.get("/api/bad-credentials", (_req, res) => {
    // INTENTIONALLY INVALID: a credentialed browser fetch cannot use wildcard origin.
    res.set("Access-Control-Allow-Origin", "*");
    res.set("Access-Control-Allow-Credentials", "true");
    res.json({
      message:
        "A browser must reject this combination with credentials: include.",
    });
  });

  app.get("/api/hidden-header", (req, res) => {
    // Allow reading the body but do not expose the custom X-Lab-Request-Id header.
    // The browser can display the header in DevTools while fetch().headers cannot read it.
    res.vary("Origin");
    const origin = req.get("Origin");
    if (allowedOrigins.includes(origin))
      res.set("Access-Control-Allow-Origin", origin);
    res.json({
      message: "Body readable; custom response header remains hidden from JS.",
    });
  });

  app.get("/health", (_req, res) => res.json({ status: "up" }));
  app.use((_error, _req, res, _next) =>
    res.status(400).json({ error: "Invalid request body." }),
  );
  return app;
}
