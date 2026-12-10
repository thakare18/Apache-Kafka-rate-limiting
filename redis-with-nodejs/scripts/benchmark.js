// Folder: scripts/ contains helper tools; these do not run as part of the API server.
// This script calls an ALREADY RUNNING server to compare cached and bypassed reads.
import { performance } from "node:perf_hooks";

// Override API_BASE_URL when the server is running on another local port.
const base = process.env.API_BASE_URL ?? "http://127.0.0.1:3017";
async function request(path, method = "GET") {
  // Measure the entire HTTP round trip, not just the handler's internal duration.
  const start = performance.now();
  const response = await fetch(`${base}${path}`, { method });
  const result = await response.json();
  if (!response.ok)
    throw new Error(`${method} ${path}: HTTP ${response.status}`);
  return {
    source: result.source,
    wallMs: Number((performance.now() - start).toFixed(2)),
  };
}
try {
  // Reset only this lab's cached todos response so the first read is a cache miss.
  await request("/cache/todos", "DELETE");
  const first = await request("/todos");
  const cached = [];
  const uncached = [];
  // Requests are sequential so their order and individual timings remain clear.
  for (let i = 0; i < 5; i++) cached.push(await request("/todos"));
  for (let i = 0; i < 5; i++)
    uncached.push(await request("/todos?cache=false"));
  // Sum the five timings, divide by the number of requests and round for display.
  const average = (rows) =>
    Number(
      (rows.reduce((sum, x) => sum + x.wallMs, 0) / rows.length).toFixed(2),
    );
  console.log(
    JSON.stringify(
      {
        first,
        cached,
        uncached,
        averageCachedMs: average(cached),
        averageUncachedMs: average(uncached),
        note: "Local illustrative timings; not a production benchmark.",
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
