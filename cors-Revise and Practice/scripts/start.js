// Folder: scripts/ holds launch helpers, not browser code or route definitions.
// One command starts an API and two copies of the frontend on different origins.
import { createBackend } from "../backend/app.js";
import { createFrontend } from "../frontend/server.js";

const servers = [];
function listen(app, port) {
  return new Promise((resolve, reject) => {
    const server = app.listen(port, "127.0.0.1");
    server.once("error", reject);
    server.once("listening", () => {
      servers.push(server);
      resolve();
    });
  });
}
async function closeAll() {
  // Close only the servers started by this script, including open keep-alive sockets.
  await Promise.all(
    servers.map(
      (server) =>
        new Promise((resolve) => {
          server.closeAllConnections();
          server.close(resolve);
        }),
    ),
  );
}

try {
  const allowedOrigins = ["http://127.0.0.1:5178"];
  const backend = createBackend({
    allowedOrigins,
    onRequest: (event) =>
      console.log(
        "[API]",
        event.method,
        event.path,
        "Origin:",
        event.origin ?? "(none)",
      ),
  });
  await listen(backend, 4020);
  await listen(createFrontend(), 5178);
  await listen(createFrontend(), 5179);
  console.log("\nAllowed frontend: http://127.0.0.1:5178");
  console.log("Disallowed frontend: http://127.0.0.1:5179");
  console.log("API: http://127.0.0.1:4020\nCtrl+C stops all three.");
} catch (error) {
  console.error(error.message);
  await closeAll();
  process.exitCode = 1;
}
process.once("SIGINT", closeAll);
process.once("SIGTERM", closeAll);
