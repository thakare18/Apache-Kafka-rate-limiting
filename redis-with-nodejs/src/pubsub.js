// Folder: src/ holds runnable examples.
// This file broadcasts live messages or listens for them, depending on the mode.
// Pub/Sub does not save messages for subscribers that are offline.
import { createRedis, closeRedis, key } from "./redis.js";

const redis = createRedis();
// A channel is a message topic, not a stored Redis key containing message history.
const channel = key("notifications");
try {
  await redis.connect();
  const mode = process.argv[2];
  if (mode === "subscribe") {
    // Register the listener before subscribing so incoming messages can be handled.
    redis.on("message", (name, message) => console.log(`[${name}] ${message}`));
    await redis.subscribe(channel);
    console.log(
      `Subscribed to ${channel}. Publish in another terminal. Ctrl+C exits.`,
    );
    // Keep this process alive until Ctrl+C (SIGINT) or a stop signal (SIGTERM).
    // The resolve callback is triggered by the signal listeners below, not by a timer.
    await new Promise((resolve) => {
      process.once("SIGINT", resolve);
      process.once("SIGTERM", resolve);
    });
    // Leave subscription mode before closing this connection.
    await redis.unsubscribe(channel);
  } else if (mode === "publish") {
    const message = process.argv.slice(3).join(" ") || "Hello from Node.js";
    // PUBLISH returns the number of active subscribers, not a stored-message ID.
    // This publisher is a separate process/connection from the subscriber.
    console.log("Active subscribers:", await redis.publish(channel, message));
  } else {
    throw new Error(
      "Usage: npm run pubsub -- subscribe OR npm run pubsub -- publish [message]",
    );
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await closeRedis(redis);
}
