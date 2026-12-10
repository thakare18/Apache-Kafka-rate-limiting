// Folder: src/ contains the executable examples.
// This file collects one async function per Redis topic; demos.js chooses which to run.
// An async function can await Redis's reply before executing its next instruction.
import { key } from "./redis.js";

// Each practical resets ONLY its own named keys. Never run FLUSHDB/FLUSHALL here.
export const practicals = {
  async strings(redis) {
    // Keep each example's data under its own descriptive, prefixed key.
    const name = key("demo:strings:name");
    const count = key("demo:strings:views");
    const message = key("demo:strings:message");
    const session = key("demo:strings:session");
    await redis.del(name, count, message, session);
    // MSET writes several key/value pairs; MGET reads them in the requested order.
    await redis.mset(name, "Prathamesh", message, "Hello Redis");
    const names = await redis.mget(name, message);
    // NX = only if absent: this returns null because the name was just created.
    const blockedOverwrite = await redis.set(name, "Someone else", "NX");
    // XX = only if already present, so this update succeeds.
    await redis.set(name, "Prathamesh Thakare", "XX");
    // Missing counters start from 0. These atomic operations calculate 0+1+9-1-2 = 7.
    await redis.incr(count);
    await redis.incrby(count, 9);
    await redis.decr(count);
    await redis.decrby(count, 2);
    // APPEND adds text to the end; GETRANGE reads inclusive, zero-based byte offsets.
    await redis.append(message, "!");
    const substring = await redis.getrange(message, 0, 4);
    // Overwrite bytes starting at offset 6. Existing bytes beyond the replacement stay.
    // "Hello Redis!" therefore becomes "Hello Node!!", not "Hello Node!".
    await redis.setrange(message, 6, "Node!");
    // JSON.stringify turns an object into a string; EX 30 gives it a 30-second TTL.
    await redis.set(session, JSON.stringify({ userId: 1 }), "EX", 30);
    return {
      // Values from GET are strings; EXISTS is 0/1; TTL is seconds; TYPE names the type.
      names,
      blockedOverwrite,
      updatedName: await redis.get(name),
      counter: await redis.get(count),
      substring,
      message: await redis.get(message),
      exists: await redis.exists(name),
      ttl: await redis.ttl(session),
      session: JSON.parse(await redis.get(session)),
      type: await redis.type(name),
    };
  },

  async lists(redis) {
    // Use separate lists to demonstrate a FIFO queue and a LIFO stack.
    const queue = key("demo:lists:queue");
    const stack = key("demo:lists:stack");
    await redis.del(queue, stack);
    // LPUSH inserts on the left: after these writes, the list is [job-2, job-1].
    await redis.lpush(queue, "job-1");
    await redis.lpush(queue, "job-2");
    // 0 through -1 reads every element; -1 refers to the final position.
    const before = await redis.lrange(queue, 0, -1);
    // RPOP removes the oldest job from the right: job-1.
    const firstJob = await redis.rpop(queue);
    // RPUSH inserts on the right, showing the opposite insertion direction.
    await redis.rpush(queue, "job-3");
    // A stack pushes and pops at the same end, so page-2 will be removed first.
    await redis.lpush(stack, "page-1");
    await redis.lpush(stack, "page-2");
    return {
      // LLEN counts elements; LINDEX reads one element without removing it.
      before,
      firstJob,
      stackTop: await redis.lpop(stack),
      queueLength: await redis.llen(queue),
      firstRemaining: await redis.lindex(queue, 0),
      remaining: await redis.lrange(queue, 0, -1),
    };
  },

  async sets(redis) {
    const first = key("demo:sets:backend");
    const second = key("demo:sets:frontend");
    await redis.del(first, second);
    // SADD ignores repeated members; Prathamesh is stored only once.
    await redis.sadd(first, "Prathamesh", "Asha", "Prathamesh");
    await redis.sadd(second, "Asha", "Ravi");
    // SCARD counts unique members. SISMEMBER returns 1 when a member is present.
    const uniqueCount = await redis.scard(first);
    const member = await redis.sismember(first, "Prathamesh");
    // SUNION combines both sets. sort() is JavaScript: it makes printed order stable.
    const union = (await redis.sunion(first, second)).sort();
    // SINTER = members in both sets; SDIFF = members in the first but not the second.
    const intersection = await redis.sinter(first, second);
    const difference = await redis.sdiff(first, second);
    // SREM deletes a member; SMEMBERS lists the members still in that set.
    await redis.srem(first, "Asha");
    return {
      uniqueCount,
      member,
      union,
      intersection,
      difference,
      remaining: await redis.smembers(first),
    };
  },

  async hashes(redis) {
    const user = key("demo:hashes:user:1");
    await redis.del(user);
    // HSET stores several fields inside one Redis key, like a flat record.
    await redis.hset(user, { name: "Prathamesh", city: "Mumbai", visits: 0 });
    // HINCRBY changes one numeric field without rewriting the complete record.
    await redis.hincrby(user, "visits", 1);
    // HGET reads one field; HKEYS reads field names; HDEL removes only that field.
    const city = await redis.hget(user, "city");
    const fields = await redis.hkeys(user);
    await redis.hdel(user, "visits");
    // HGETALL returns an object of string-valued fields; HEXISTS reports 0 or 1.
    return {
      city,
      fields,
      user: await redis.hgetall(user),
      missingField: await redis.hexists(user, "visits"),
    };
  },

  async sortedsets(redis) {
    const board = key("demo:sortedsets:leaderboard");
    await redis.del(board);
    // ZADD accepts score/member pairs. Scores determine order; members stay unique.
    await redis.zadd(board, 100, "Prathamesh", 80, "Asha", 95, "Ravi");
    // ZRANGE normally sorts from low to high. WITHSCORES includes each score.
    const ascending = await redis.zrange(board, 0, -1, "WITHSCORES");
    // Raise Asha from 80 to 110; Redis automatically moves her to the correct position.
    await redis.zincrby(board, 30, "Asha");
    return {
      // REV reads high to low; range 0..0 gets just the first-ranked member.
      ascending,
      descending: await redis.zrange(board, 0, -1, "REV", "WITHSCORES"),
      winner: (await redis.zrange(board, 0, 0, "REV"))[0],
      // Rank 0 means first; score and rank are different pieces of information.
      zeroBasedRank: await redis.zrevrank(board, "Prathamesh"),
      score: await redis.zscore(board, "Asha"),
    };
  },

  async streams(redis) {
    const stream = key("demo:streams:orders");
    await redis.del(stream);
    // XADD appends a field/value event. * asks Redis to generate its ordered entry ID.
    const firstId = await redis.xadd(
      stream,
      "*",
      "orderId",
      "101",
      "status",
      "created",
    );
    const secondId = await redis.xadd(
      stream,
      "*",
      "orderId",
      "102",
      "status",
      "paid",
    );
    // XRANGE - + reads the full range; XREAD after 0-0 reads existing history.
    const history = await redis.xrange(stream, "-", "+");
    const read = await redis.xread("COUNT", 10, "STREAMS", stream, "0-0");
    // Additional practice: an acknowledged consumer-group delivery.
    // Starting the group at 0 makes existing entries available to its consumers.
    await redis.xgroup("CREATE", stream, "order-workers", "0");
    // > asks for entries not yet delivered to this group; worker-1 receives this batch.
    const deliveries = await redis.xreadgroup(
      "GROUP",
      "order-workers",
      "worker-1",
      "COUNT",
      10,
      "STREAMS",
      stream,
      ">",
    );
    // ioredis returns [[stream, [[id, fields], ...]]]. Extract each ID from that shape.
    const ids = deliveries[0][1].map(([id]) => id);
    // ...ids spreads the ID array into arguments. XACK clears pending status, not history.
    await redis.xack(stream, "order-workers", ...ids);
    // XPENDING's first item is the number of delivered but unacknowledged entries.
    const pending = await redis.xpending(stream, "order-workers");
    return {
      firstId,
      secondId,
      history,
      read,
      acknowledged: ids.length,
      pendingCount: pending[0],
    };
  },

  async geo(redis) {
    const places = key("demo:geo:places");
    await redis.del(places);
    // Redis expects longitude BEFORE latitude.
    await redis.geoadd(
      places,
      72.8777,
      19.076,
      "Mumbai",
      73.8567,
      18.5204,
      "Pune",
    );
    return {
      // GEOPOS reads stored coordinates; GEODIST calculates straight geographic distance.
      positions: await redis.geopos(places, "Mumbai", "Pune"),
      distanceKm: await redis.geodist(places, "Mumbai", "Pune", "km"),
      // Find members within 200 km of Mumbai, nearest first, including their distances.
      nearby: await redis.geosearch(
        places,
        "FROMLONLAT",
        72.8777,
        19.076,
        "BYRADIUS",
        200,
        "km",
        "ASC",
        "WITHDIST",
      ),
    };
  },

  async other(redis) {
    const bits = key("demo:other:attendance");
    const visitors = key("demo:other:visitors");
    const json = key("demo:other:profile");
    await redis.del(bits, visitors, json);
    // Treat bit offsets 1 and 3 as two active days: each flag needs only one bit.
    await redis.setbit(bits, 1, 1);
    await redis.setbit(bits, 3, 1);
    // HyperLogLog estimates distinct visitors; adding visitor-a twice does not double it.
    await redis.pfadd(visitors, "visitor-a", "visitor-b", "visitor-a");
    // This is JSON stored as an ordinary string, not a RedisJSON document/module command.
    await redis.set(
      json,
      JSON.stringify({ name: "Prathamesh", skills: ["Node.js", "Redis"] }),
    );
    return {
      // GETBIT reads one flag; BITCOUNT counts set bits; PFCOUNT estimates unique items.
      dayOne: await redis.getbit(bits, 1),
      activeDays: await redis.bitcount(bits),
      estimatedVisitors: await redis.pfcount(visitors),
      profile: JSON.parse(await redis.get(json)),
    };
  },
};
