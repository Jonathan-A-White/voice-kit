// A hook with no limit of its own gets vitest's 10 s, and closing a Chromium browser on a loaded host can take
// longer (seen at load 13.8), which fails the gate with every test passing. The rig's config gives every hook 60 s.
import { describe, expect, it } from 'vitest';
import config from '../vitest.config.ts';

describe('vitest.config.ts', () => {
  it('gives a hook with no limit of its own 60 s', () => {
    expect(config.test?.hookTimeout).toBe(60_000);
  });
});
