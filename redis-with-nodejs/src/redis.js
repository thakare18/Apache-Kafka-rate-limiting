// Folder: src/ contains the application and runnable learning examples.
// This file shares Redis connection, key-naming and cleanup helpers between them.
import Redis from "ioredis";

// Create a client object. The caller opens the network connection with connect().
export function createRedis() {
  // REDIS_URL comes from .env; ?? uses the local lab URL when it is not provided.
  const client = new Redis(process.env.REDIS_URL ?? "redis://127.0.0.1:6381", {
    // Wait for an explicit connect() call instead of connecting during construction.
    lazyConnect: true,
    // Reject commands while disconnected instead of keeping them in a waiting queue.
    enableOfflineQueue: false,
    // Give the initial connection attempt at most 1.5 seconds.
    connectTimeout: 1500,
    maxRetriesPerRequest: 1,
    // Returning null disables automatic reconnection in this learning example.
    retryStrategy: () => null,
  });
  // Handle the error event; callers report failures from connect()/command promises.
  // This avoids printing the same connection failure through two different paths.
  client.on("error", () => {});
  return client;
}

export function key(suffix) {
  // A prefix groups our keys, e.g. redis-course:cache:todos, without real folders.
  return `${process.env.KEY_PREFIX ?? "redis-course"}:${suffix}`;
}

// Release the socket so a completed script can exit normally.
export async function closeRedis(client) {
  if (client.status === "ready") {
    // QUIT asks Redis to close cleanly; finally disconnects even if QUIT fails.
    try {
      await client.quit();
    } finally {
      client.disconnect();
    }
  } else {
    // A failed or unopened connection cannot send QUIT, so close it locally.
    client.disconnect();
  }
}
