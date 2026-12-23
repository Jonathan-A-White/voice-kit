// @vitest-environment jsdom
// The bar's press against React's own timing (mw-06ggew.27): a finger can go down after a draw and before that draw's passive
// effects have run, and a late reset there wiped the press, so letting go called nothing and the microphone stayed open. No
// act() and no testing-library here: act flushes the effects before the press can land, which hides the fault.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useBarPress } from '../src/useTalk.js';

const log: string[] = [];

/** The bar over a caller that listens from the press until a moment after the release, as a recogniser does. */
function Bar() {
  const [listening, setListening] = useState(false);
  const press = useBarPress({
    listening,
    onPress: () => {
      log.push('press');
      setListening(true);
    },
    onRelease: () => {
      log.push('release');
      setTimeout(() => setListening(false), 20);
    },
    onAbort: () => log.push('abort'),
  });
  return <button {...press.handlers} data-state={press.state} />;
}

const send = (button: Element, type: string) => button.dispatchEvent(new MouseEvent(type, { bubbles: true }));
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Resolves in the microtask after `done()` turns true: after React's commit, before its passive effects. */
function seen(target: Node, done: () => boolean): Promise<void> {
  return new Promise((resolve) => {
    const observer = new MutationObserver(() => {
      if (!done()) return;
      observer.disconnect();
      resolve();
    });
    observer.observe(target, { childList: true, subtree: true, attributes: true });
  });
}

let box: HTMLDivElement;
let root: Root;

beforeEach(() => {
  log.length = 0;
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
});

afterEach(() => {
  root.unmount();
  box.remove();
});

describe('a press that lands before the last draw’s effects have run', () => {
  it('the moment the bar is drawn: letting go releases it once, and it ends idle', async () => {
    const drawn = seen(box, () => box.querySelector('button') !== null);
    root.render(<Bar />);
    await drawn;
    const button = box.querySelector('button')!;
    send(button, 'pointerdown');
    await sleep(50);
    send(button, 'pointerup');
    await sleep(100);
    expect(log).toEqual(['press', 'release']);
    expect(button.dataset.state).toBe('idle');
  });

  it('the moment the first hold ends: the second press is released too, and it ends idle', async () => {
    root.render(<Bar />);
    await sleep(50);
    const button = box.querySelector('button')!;
    send(button, 'pointerdown');
    await sleep(50);
    expect(button.dataset.state).toBe('listening');
    const ended = seen(button, () => button.dataset.state === 'idle');
    send(button, 'pointerup');
    await ended;
    send(button, 'pointerdown');
    await sleep(50);
    send(button, 'pointerup');
    await sleep(100);
    expect(log).toEqual(['press', 'release', 'press', 'release']);
    expect(button.dataset.state).toBe('idle');
  });
});
