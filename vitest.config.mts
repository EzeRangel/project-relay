import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    // Each integration test file provisions its own ephemeral Neon branch.
    // Running all of them at once intermittently trips the Neon API, so cap
    // the number of files executing in parallel.
    maxWorkers: 4,
  },
});
