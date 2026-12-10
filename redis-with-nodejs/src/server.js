// Folder: src/ holds the running app and examples.
// This file is the API entry point used by "npm start".
import { createServer } from "node:http";
import { createApp } from "./app.js";
import { createRedis, closeRedis } from "./redis.js";

const redis = createRedis();
// Try Redis at startup, but allow the app's data-source fallback when it is unavailable.
try {
  await redis.connect();
} catch {
  console.warn("Redis unavailable. /todos will use the data source directly.");
}

// Environment variables arrive as strings; convert numeric configuration explicitly.
const port = Number(process.env.PORT ?? 3017);
const ttlSeconds = Number(process.env.CACHE_TTL_SECONDS ?? 30);
// createApp defines routes; createServer wraps them in a Node.js HTTP server.
const server = createServer(createApp({ redis, ttlSeconds }));
// 127.0.0.1 binds the learning server to this machine rather than all interfaces.
server.listen(port, "127.0.0.1", () =>
  console.log(`Redis caching demo: http://127.0.0.1:${port}`),
);
// Release HTTP and Redis resources when the learner stops the process.
async function stop() {
  // Closing active sockets prevents keep-alive clients from delaying local shutdown.
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await closeRedis(redis);
}
// once attaches a handler that runs at most once for each of these signal events.
process.once("SIGINT", stop);
process.once("SIGTERM", stop);
