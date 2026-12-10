// Folder: src/ contains the application code.
// This file builds the Express routes and cache-aside flow; server.js opens the port.
import express from "express";
// Promise-based delay lets us simulate a slow data source without blocking Node.js.
import { setTimeout as delay } from "node:timers/promises";
// performance.now() measures elapsed time more appropriately than a calendar date.
import { performance } from "node:perf_hooks";
import { key } from "./redis.js";

// Load original data either from a configured HTTP API or the local sample source.
export async function loadTodos() {
  if (process.env.UPSTREAM_URL) {
    // Cancel a slow HTTP request after five seconds instead of waiting indefinitely.
    const response = await fetch(process.env.UPSTREAM_URL, {
      signal: AbortSignal.timeout(5000),
    });
    // fetch does not reject just because the response is HTTP 404/500: check ok.
    if (!response.ok)
      throw new Error(`Upstream returned HTTP ${response.status}`);
    const data = await response.json();
    if (!Array.isArray(data))
      throw new Error("The upstream API must return a JSON array");
    return data;
  }
  // This deliberate 250 ms wait illustrates caching; it is not a database benchmark.
  await delay(250);
  return [
    { id: 1, title: "Understand Redis data types", completed: true },
    { id: 2, title: "Build a Node.js cache", completed: false },
    { id: 3, title: "Compare cache hits and misses", completed: false },
  ];
}

// Passing redis/fetchTodos as arguments lets tests control these dependencies.
// TTL means time to live: the cached response expires after this many seconds.
export function createApp({
  redis,
  fetchTodos = loadTodos,
  ttlSeconds = 30,
  cacheKey = key("cache:todos"),
}) {
  if (!Number.isInteger(ttlSeconds) || ttlSeconds < 1)
    throw new Error("Cache TTL must be a positive integer");
  const app = express();
  // Omit the optional header that advertises the web framework's name.
  app.disable("x-powered-by");

  // A small route directory helps a learner discover the available endpoints.
  app.get("/", (_req, res) =>
    res.json({
      routes: [
        "GET /todos",
        "GET /todos?cache=false",
        "DELETE /cache/todos",
        "GET /health",
      ],
    }),
  );
  // PING confirms Redis responds. 503 means a dependency is currently unavailable.
  app.get("/health", async (_req, res) => {
    try {
      res.json({ app: "up", redis: await redis.ping() });
    } catch {
      res.status(503).json({ app: "up", redis: "unavailable" });
    }
  });

  app.get("/todos", async (req, res, next) => {
    const start = performance.now();
    // Query-string values are strings. ?cache=false deliberately skips Redis.
    const bypass = req.query.cache === "false";
    let source = bypass ? "BYPASS" : "MISS";
    // undefined means no usable data has been obtained for this request yet.
    let data;
    if (!bypass) {
      try {
        // Step 1: try the fast cached copy before calling the original data source.
        const cached = await redis.get(cacheKey);
        if (cached !== null) {
          // Redis GET returns text; parse and validate it before using it as data.
          const parsed = JSON.parse(cached);
          if (!Array.isArray(parsed)) throw new Error("Invalid cached payload");
          data = parsed;
          source = "HIT";
        }
        // A disconnected Redis or corrupt JSON must not prevent loading fresh data.
      } catch {
        source = "FALLBACK";
      }
    }
    try {
      if (data === undefined) {
        // Step 2: only a miss, fallback or bypass reaches the original source.
        data = await fetchTodos();
        if (!bypass) {
          // Step 3: store JSON and its expiration atomically in one SET command.
          // A failed cache write still allows the successfully loaded data to return.
          try {
            await redis.set(cacheKey, JSON.stringify(data), "EX", ttlSeconds);
          } catch {
            source = "FALLBACK";
          }
        }
      }
      // X-Cache makes the chosen path visible in the browser's network inspector.
      res.set("X-Cache", source);
      // Disable browser caching so repeated requests visibly exercise the Redis cache.
      res.set("Cache-Control", "no-store");
      res.json({
        source,
        durationMs: Number((performance.now() - start).toFixed(2)),
        data,
      });
      // Send source failures to Express's error handler at the end of this file.
    } catch (error) {
      next(error);
    }
  });

  // Local learning endpoint; add authorization before exposing any cache-management API.
  app.delete("/cache/todos", async (_req, res) => {
    // Delete only this response's key; the next request must reload the source.
    try {
      res.json({ removed: await redis.del(cacheKey) });
    } catch {
      res
        .status(503)
        .json({ error: "Redis unavailable; cache was not cleared" });
    }
  });
  // Express recognizes four arguments as an error handler. Prefix _ marks unused ones.
  // 502 tells the client that the upstream data source failed; omit private error details.
  app.use((_error, _req, res, _next) =>
    res.status(502).json({ error: "The data source could not be loaded" }),
  );
  return app;
}
