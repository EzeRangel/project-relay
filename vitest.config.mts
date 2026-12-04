import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    // Each integration test file provisions its own ephemeral Neon branch.
    // Running all of them at once intermittently trips the Neon API, so cap
    // the number of files executing in parallel.
    maxWorkers: 4,
    // Every assertion that touches the database pays a websocket round trip to
    // Neon. The 5 s default is too tight for a test that writes and reads back.
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});
