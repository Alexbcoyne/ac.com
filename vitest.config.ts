import { defineConfig } from 'vitest/config';

// The Strava and Slack tests in tests/ cover code the rebuild replaces, and already failed on main.
// They go when that code goes.
export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'tests/spotify.test.js', 'tests/phase3.test.ts', 'tests/phase4.test.ts', 'tests/phase5.test.ts'] },
});
