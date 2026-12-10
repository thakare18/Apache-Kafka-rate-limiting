// Folder: src/ holds the application and examples.
// This file is the command-line menu for the data-type functions in practicals.js.
import { createRedis, closeRedis } from "./redis.js";
import { practicals } from "./practicals.js";

// For "node src/demos.js strings", argv[2] is "strings". No argument means all.
const topic = process.argv[2] ?? "all";
// Object.entries gives [name, function] pairs. A single topic uses the same shape.
const selected =
  topic === "all" ? Object.entries(practicals) : [[topic, practicals[topic]]];
// Reject an unknown topic before opening a Redis connection.
if (selected.some(([, run]) => !run)) {
  console.error(`Choose: all, ${Object.keys(practicals).join(", ")}`);
  // A nonzero exit code tells the terminal or automation that the command failed.
  process.exitCode = 1;
} else {
  const redis = createRedis();
  try {
    await redis.connect();
    // await runs examples one at a time, keeping the printed results easy to follow.
    for (const [name, run] of selected) {
      console.log(`\n--- ${name} ---`);
      // JSON formatting adds indentation; the data itself comes from Redis commands.
      console.log(JSON.stringify(await run(redis), null, 2));
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    // finally runs on success and on failure, preventing an open socket from lingering.
  } finally {
    await closeRedis(redis);
  }
}
