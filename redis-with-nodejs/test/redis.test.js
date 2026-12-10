// Folder: test/ contains automated checks, not the application that users run.
// These tests talk to a REAL local Redis and use temporary HTTP servers.
// Run them with "npm test" after starting the Redis service in compose.yaml.
import test from 'node:test';
// Assertions throw when an observed value does not match the expected result.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { createRedis, closeRedis, key } from '../src/redis.js';
import { practicals } from '../src/practicals.js';
import { createApp } from '../src/app.js';

// Give each run unique keys so the tests cannot delete the normal demo's keys.
process.env.KEY_PREFIX = `redis-course-test:${randomUUID()}`;

test('Redis practicals and real cache behavior', async t => {
  const redis = createRedis();
  await redis.connect();
  // t.after runs cleanup even if a subtest fails.
  t.after(async () => {
    // Limit cleanup to this test run's random namespace.
    const keys = [];
    let cursor = '0';
    // SCAN returns a cursor and a page of keys. Keep reading until the cursor is 0.
    do {
      const page = await redis.scan(cursor, 'MATCH', key('*'), 'COUNT', 100);
      cursor = page[0]; keys.push(...page[1]);
    } while (cursor !== '0');
    // UNLINK removes only the discovered test keys, not the entire database.
    if (keys.length) await redis.unlink(...keys);
    await closeRedis(redis);
  });

  await t.test('strings: conditional writes, atomic counters, JSON and expiration', async () => {
    const r = await practicals.strings(redis);
    assert.equal(r.blockedOverwrite, null);
    assert.equal(r.counter, '7');
    assert.equal(r.substring, 'Hello');
    assert.equal(r.session.userId, 1);
    const expiring = key('expires');
    // PX uses milliseconds. Wait past the expiry and verify the missing-key result.
    await redis.set(expiring, 'value', 'PX', 50);
    await delay(100);
    assert.equal(await redis.get(expiring), null);
    assert.equal(await redis.ttl(expiring), -2);
  });
  await t.test('lists preserve FIFO and LIFO order', async () => {
    // The queue returns its oldest item; the stack returns its newest item.
    const r = await practicals.lists(redis);
    assert.equal(r.firstJob, 'job-1'); assert.equal(r.stackTop, 'page-2');
    assert.deepEqual(r.remaining, ['job-2', 'job-3']);
  });
  await t.test('sets remove duplicates and support set operations', async () => {
    // A repeated member counts once, and intersection/difference compare membership.
    const r = await practicals.sets(redis);
    assert.equal(r.uniqueCount, 2); assert.deepEqual(r.intersection, ['Asha']);
    assert.deepEqual(r.difference, ['Prathamesh']);
  });
  await t.test('hashes retrieve individual fields and update counters', async () => {
    // HEXISTS returns 0 after that field has been deleted.
    const r = await practicals.hashes(redis);
    assert.equal(r.city, 'Mumbai'); assert.equal(r.missingField, 0);
  });
  await t.test('sorted sets reorder when a score changes', async () => {
    // Asha's increased score makes her first; Prathamesh then has zero-based rank 1.
    const r = await practicals.sortedsets(redis);
    assert.equal(r.winner, 'Asha'); assert.equal(r.zeroBasedRank, 1);
  });
  await t.test('streams replay history and acknowledge group messages', async () => {
    // Both historical events are read, then acknowledged so none remain pending.
    const r = await practicals.streams(redis);
    assert.equal(r.history.length, 2); assert.equal(r.read[0][1].length, 2);
    assert.equal(r.acknowledged, 2); assert.equal(r.pendingCount, 0);
  });
  await t.test('geospatial search uses longitude, latitude and kilometer units', async () => {
    // Check a sensible distance range, rather than assuming exact rounded coordinates.
    const r = await practicals.geo(redis);
    assert(Number(r.distanceKm) > 100 && Number(r.distanceKm) < 150);
    assert.deepEqual(r.nearby.map(x => x[0]), ['Mumbai', 'Pune']);
  });
  await t.test('bitmaps, HyperLogLog and serialized JSON', async () => {
    const r = await practicals.other(redis);
    assert.equal(r.activeDays, 2); assert.equal(r.estimatedVisitors, 2);
    assert.equal(r.profile.name, 'Prathamesh');
  });
  await t.test('blocking list consumer receives a produced item', async () => {
    // The worker blocks on its own socket while the main socket can still push a job.
    const worker = createRedis(); await worker.connect();
    try {
      const list = key('blocking-list');
      const reading = worker.brpop(list, 2);
      await redis.lpush(list, 'job-1');
      assert.deepEqual(await reading, [list, 'job-1']);
    } finally { await closeRedis(worker); }
  });
  await t.test('pub/sub delivers to an active separate subscriber', async () => {
    const sub = createRedis(); await sub.connect();
    try {
      const channel = key('pubsub');
      await sub.subscribe(channel);
      // Install a one-message listener before publishing; timeout prevents a stuck test.
      const received = once(sub, 'message', { signal: AbortSignal.timeout(2000) });
      assert.equal(await redis.publish(channel, 'hello'), 1);
      assert.deepEqual(await received, [channel, 'hello']);
      await sub.unsubscribe(channel);
    } finally { await closeRedis(sub); }
  });
  await t.test('cache hit skips the data source; expiry, invalidation, corruption and failures work', async () => {
    // Increment a counter whenever the source is called: a cache HIT must not increment it.
    let reads = 0;
    const app = createApp({ redis, ttlSeconds: 1, cacheKey: key('http-cache'), fetchTodos: async () => [{ id: ++reads }] });
    const server = app.listen(0, '127.0.0.1'); await once(server, 'listening');
    // Port 0 asks the OS for a free port, avoiding conflicts with the learner's API.
    const base = `http://127.0.0.1:${server.address().port}`;
    const get = async path => (await fetch(base + path)).json();
    try {
      assert.equal((await get('/todos')).source, 'MISS');
      assert.equal((await get('/todos')).source, 'HIT'); assert.equal(reads, 1);
      assert.equal((await get('/todos?cache=false')).source, 'BYPASS'); assert.equal(reads, 2);
      // Wait past the one-second TTL: the next request must read the source again.
      await delay(1100);
      assert.equal((await get('/todos')).source, 'MISS'); assert.equal(reads, 3);
      await fetch(base + '/cache/todos', { method: 'DELETE' });
      assert.equal((await get('/todos')).source, 'MISS'); assert.equal(reads, 4);
      // Deliberately corrupt the cached text; fallback should replace it with valid JSON.
      await redis.set(key('http-cache'), 'not valid JSON');
      assert.equal((await get('/todos')).source, 'FALLBACK'); assert.equal(reads, 5);
      assert.equal((await get('/todos')).source, 'HIT');
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }

    // A deliberately disconnected client simulates cache failure without stopping Redis.
    const closedRedis = createRedis(); closedRedis.disconnect();
    const fallback = createApp({ redis: closedRedis, fetchTodos: async () => [{ id: 99 }] }).listen(0, '127.0.0.1');
    await once(fallback, 'listening');
    try {
      const response = await fetch(`http://127.0.0.1:${fallback.address().port}/todos`);
      assert.equal(response.status, 200); assert.equal((await response.json()).source, 'FALLBACK');
    } finally { fallback.closeAllConnections(); await new Promise(resolve => fallback.close(resolve)); }
  });
  await t.test('upstream failures return 502 and invalid TTL is rejected', async () => {
    // Invalid configuration fails immediately, and a failed data source becomes HTTP 502.
    assert.throws(() => createApp({ redis, ttlSeconds: 0 }));
    const server = createApp({ redis, fetchTodos: async () => { throw new Error('offline'); }, cacheKey: key('failed-upstream') }).listen(0, '127.0.0.1');
    await once(server, 'listening');
    try {
      const response = await fetch(`http://127.0.0.1:${server.address().port}/todos`);
      assert.equal(response.status, 502);
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
});
