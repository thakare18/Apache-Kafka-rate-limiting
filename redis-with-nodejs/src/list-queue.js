// Folder: src/ holds runnable examples.
// This file can be a job producer OR a worker, selected by a terminal argument.
// Start the two modes in different terminals so each owns its Redis connection.
import { createRedis, closeRedis, key } from "./redis.js";

const redis = createRedis();
try {
  await redis.connect();
  // argv[2] is "produce" or "consume" in the npm commands shown in the README.
  const mode = process.argv[2];
  // Both processes must use the same Redis URL, prefix and list name.
  const queue = key("queue:jobs");
  if (mode === "produce") {
    // Join the remaining words into a task name; use a default when none are given.
    const job = {
      task: process.argv.slice(3).join(" ") || "send-welcome-email",
      createdAt: new Date().toISOString(),
    };
    // Redis lists hold strings, so serialize the job object and add it on the left.
    await redis.lpush(queue, JSON.stringify(job));
    console.log("Queued:", job);
  } else if (mode === "consume") {
    console.log("Waiting for one job, up to 20 seconds...");
    // BRPOP waits for an item, removes it from the right and returns [key, value].
    // LPUSH + BRPOP gives FIFO order: the oldest queued job is taken first.
    const item = await redis.brpop(queue, 20);
    // A 20-second timeout returns null. Otherwise turn the saved string into an object.
    console.log(
      item
        ? JSON.parse(item[1])
        : "No job received. Run the producer in another terminal.",
    );
  } else {
    throw new Error(
      "Usage: npm run queue -- produce [task] OR npm run queue -- consume",
    );
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  // This basic queue has no acknowledgment: a crash after a pop can lose that job.
  await closeRedis(redis);
}
