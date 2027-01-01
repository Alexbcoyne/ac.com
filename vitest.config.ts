import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['src/**/*.test.ts', 'tests/phase3.test.ts', 'tests/phase4.test.ts', 'tests/phase5.test.ts', 'tests/phase6.test.ts'] },
});
