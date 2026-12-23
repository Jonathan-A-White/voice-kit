import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      'voice-kit/wake': fileURLToPath(new URL('./packages/wake/src/index.ts', import.meta.url)),
      'voice-kit/speech/react': fileURLToPath(new URL('./packages/speech/src/react.tsx', import.meta.url)),
      'voice-kit/speech': fileURLToPath(new URL('./packages/speech/src/index.ts', import.meta.url)),
      'voice-kit/testing/speech': fileURLToPath(new URL('./packages/testing/src/speech.ts', import.meta.url)),
      'voice-kit/testing/mic': fileURLToPath(new URL('./packages/testing/src/mic.ts', import.meta.url)),
      'voice-kit/testing/handsfree': fileURLToPath(new URL('./packages/testing/src/handsfree.ts', import.meta.url)),
      'voice-kit/handsfree/react': fileURLToPath(new URL('./packages/handsfree/src/react.tsx', import.meta.url)),
      'voice-kit/handsfree': fileURLToPath(new URL('./packages/handsfree/src/index.ts', import.meta.url)),
      'voice-kit/talks': fileURLToPath(new URL('./packages/talks/src/index.ts', import.meta.url)),
      'voice-kit/forms': fileURLToPath(new URL('./packages/forms/src/index.ts', import.meta.url)),
      'voice-kit/composer/listen': fileURLToPath(new URL('./packages/composer/src/listen.ts', import.meta.url)),
      'voice-kit/composer': fileURLToPath(new URL('./packages/composer/src/index.ts', import.meta.url)),
    },
  },
  // the composer's and speech's .tsx: React's automatic JSX runtime, as their tsconfigs say (jsx: react-jsx)
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    environment: 'node',
    // closing a Chromium browser on a loaded host can outrun vitest's 10 s, which failed the gate with every test passing
    hookTimeout: 60_000,
    // and a test its 5 s; the body of a timed-out test runs on into the tests after it, so one timeout fails dozens
    testTimeout: 60_000,
    include: ['packages/*/tests/**/*.test.{ts,tsx}', 'examples/*/tests/**/*.test.ts', 'scripts/*.test.mjs', 'scripts/wake-probe/*.test.mjs'],
  },
});
