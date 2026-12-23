// A hook with no limit of its own gets vitest's 10 s, and closing a Chromium browser on a loaded host can take
// longer (seen at load 13.8), which fails the gate with every test passing. A test with no limit of its own gets
// 5 s, which a very busy host can outrun too; the timed-out test's body runs on into the tests after it, so one
// timeout fails dozens. The rig's config gives every hook and every test 60 s.
import { describe, expect, it } from 'vitest';
import config from '../vitest.config.ts';

describe('vitest.config.ts', () => {
  it('gives a hook with no limit of its own 60 s', () => {
    expect(config.test?.hookTimeout).toBe(60_000);
  });

  it('gives a test with no limit of its own 60 s', () => {
    expect(config.test?.testTimeout).toBe(60_000);
  });
});
