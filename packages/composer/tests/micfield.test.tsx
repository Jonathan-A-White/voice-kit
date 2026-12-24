// @vitest-environment jsdom
// MicField (mw-06ggew.23): a hold-to-talk microphone beside any single text box or text area in an app's own form. The words
// appear in the box as he speaks, added after what the box already holds; the field never sends and never saves; whatever
// ends a hold the shown words stay; no speech support, no mic. Run against the kit's speech fakes: the transcriber the test
// drives by hand, and the fake SpeechRecognition through the real listen path (pauses, failures).
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { installMic, type MicFake } from 'voice-kit/testing/mic';
import { MicField, type MicFieldProps } from '../src/index.js';
import { clearInputs, FakeRecognizer, fakeTranscriber, installRecognizer } from './support/fakes.js';

const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

const mic = (name = 'Hold to talk') => screen.getByRole('button', { name });
const box = () => screen.getByRole('textbox') as HTMLInputElement | HTMLTextAreaElement;

type Rest = Omit<MicFieldProps, 'value' | 'onChange'>;

/** The app's own box, its text its own state, the mic beside it. */
function Form({ as = 'input', start = '', onChange, ...rest }: Rest & { as?: 'input' | 'textarea'; start?: string; onChange?: (text: string) => void }) {
  const [text, setText] = useState(start);
  const change = (next: string) => {
    setText(next);
    onChange?.(next);
  };
  return (
    <>
      {as === 'input' ? <input aria-label="Notes" value={text} onChange={(e) => change(e.target.value)} /> : <textarea aria-label="Notes" value={text} onChange={(e) => change(e.target.value)} />}
      <MicField value={text} onChange={change} {...rest} />
    </>
  );
}

async function down(target = mic()) {
  fireEvent.pointerDown(target);
  await pass();
}
async function up(target = mic()) {
  fireEvent.pointerUp(target, { clientX: 10, clientY: 10 });
  await pass();
  await pass();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
  installRecognizer();
  clearInputs();
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe.each(['input', 'textarea'] as const)('a hold by an %s', (as) => {
  it('puts the words in the box as they are heard, after what it already holds', async () => {
    const transcriber = fakeTranscriber();
    render(<Form as={as} start="Dear Sam," transcriber={transcriber} />);
    await down();
    act(() => transcriber.open());
    act(() => transcriber.yields('thanks'));
    expect(box().value).toBe('Dear Sam, thanks');
    act(() => transcriber.yields('thanks for the lift'));
    expect(box().value).toBe('Dear Sam, thanks for the lift');
    await up();
    expect(box().value).toBe('Dear Sam, thanks for the lift');
    expect(mic().getAttribute('data-state')).toBe('idle');
  });

  it('an empty box holds just the words; one that ends in a space or a new line gets no extra space', async () => {
    const transcriber = fakeTranscriber();
    const { unmount } = render(<Form as={as} transcriber={transcriber} />);
    await down();
    act(() => transcriber.yields('hello'));
    await up();
    expect(box().value).toBe('hello');
    unmount();

    // an input drops a new line from its value, so the white space it can end in is a space there
    const gap = as === 'input' ? ' ' : '\n';
    render(<Form as={as} start={`Line one${gap}`} transcriber={transcriber} />);
    await down();
    act(() => transcriber.yields('line two'));
    await up();
    expect(box().value).toBe(`Line one${gap}line two`);
  });

  it('a second hold adds after the words of the first', async () => {
    const transcriber = fakeTranscriber();
    render(<Form as={as} transcriber={transcriber} />);
    await down();
    act(() => transcriber.yields('first'));
    await up();
    await down();
    act(() => transcriber.yields('second'));
    expect(box().value).toBe('first second');
    await up();
    expect(box().value).toBe('first second');
  });

  it('settles on the recogniser’s last words on release, never replacing what was there', async () => {
    const transcriber = fakeTranscriber();
    render(<Form as={as} start="Note:" transcriber={transcriber} />);
    await down();
    act(() => transcriber.yields('almost'));
    // the recogniser's settled text is longer than the last words shown
    transcriber.yields('almost there');
    await up();
    expect(box().value).toBe('Note: almost there');
  });
});

/** A transcriber whose release does not settle until the test says so, as the recogniser's last words come a moment after the finger lifts. */
function slowTranscriber() {
  const holds: { hear(words: string): void; end(): void; settle(words: string): void }[] = [];
  const transcriber = {
    ...fakeTranscriber(),
    start(options: Parameters<ReturnType<typeof fakeTranscriber>['start']>[0]) {
      let resolve: (result: { ok: true; text: string; mode: 'on-device' }) => void = () => {};
      const settled = new Promise<{ ok: true; text: string; mode: 'on-device' }>((r) => (resolve = r));
      holds.push({ hear: (words) => options.onInterim?.(words), end: () => options.onEnd?.(), settle: (text) => resolve({ ok: true, text, mode: 'on-device' }) });
      return { ok: true as const, session: { mode: 'on-device' as const, stop: () => settled, abort: () => {} } };
    },
  };
  return { transcriber, holds };
}

describe('held again before the last hold’s words are in', () => {
  async function twoHolds() {
    const { transcriber, holds } = slowTranscriber();
    render(<Form start="A." transcriber={transcriber} />);
    await down();
    act(() => holds[0]!.hear('one'));
    await up();
    await down();
    expect(box().value).toBe('A. one');
    return holds;
  }
  const settle = async (hold: { settle(words: string): void }, words: string) => {
    await act(async () => hold.settle(words));
    await pass();
  };

  it('the first hold’s last words go before the second’s, each once', async () => {
    const holds = await twoHolds();
    act(() => holds[1]!.hear('three'));
    expect(box().value).toBe('A. one three');
    await settle(holds[0]!, 'one two');
    expect(box().value).toBe('A. one two three');
    act(() => holds[1]!.hear('three four'));
    expect(box().value).toBe('A. one two three four');
    await up();
    await settle(holds[1]!, 'three four five');
    expect(box().value).toBe('A. one two three four five');
  });

  it('an older hold that ended by itself and settles late keeps its own words', async () => {
    const { transcriber, holds } = slowTranscriber();
    render(<Form transcriber={transcriber} />);
    await down();
    act(() => holds[0]!.hear('one'));
    act(() => holds[0]!.end());
    await up();
    await down();
    act(() => holds[1]!.hear('two'));
    await settle(holds[0]!, 'one');
    expect(box().value).toBe('one two');
    await up();
    await settle(holds[1]!, 'two');
    expect(box().value).toBe('one two');
  });

  it('a slide off while a hold that ended by itself is still settling leaves the next hold its own words', async () => {
    const { transcriber, holds } = slowTranscriber();
    render(<Form transcriber={transcriber} />);
    await down();
    act(() => holds[0]!.hear('one'));
    act(() => holds[0]!.end());
    fireEvent.pointerCancel(mic());
    await pass();
    await down();
    act(() => holds[1]!.hear('two'));
    await settle(holds[0]!, 'one');
    expect(box().value).toBe('one two');
    await up();
    await settle(holds[1]!, 'two');
    expect(box().value).toBe('one two');
  });

  it('a second hold slid off keeps its words, and the first’s still settle in their place', async () => {
    const holds = await twoHolds();
    act(() => holds[1]!.hear('three'));
    fireEvent.pointerCancel(mic());
    await pass();
    await settle(holds[0]!, 'one two');
    expect(box().value).toBe('A. one two three');
  });

  it('a second hold that hears nothing leaves the first’s words to settle', async () => {
    const holds = await twoHolds();
    await up();
    await settle(holds[0]!, 'one two');
    await settle(holds[1]!, '');
    expect(box().value).toBe('A. one two');
  });
});

describe('the app’s Save empties the box before the last words are in', () => {
  async function savedMidSettle() {
    const { transcriber, holds } = slowTranscriber();
    render(<Form transcriber={transcriber} />);
    await down();
    act(() => holds[0]!.hear('milk'));
    await up();
    fireEvent.change(box(), { target: { value: '' } });
    return holds;
  }

  it.each(['milk', 'milk and eggs'])('the words that settle (%j) do not come back into the emptied box', async (final) => {
    const holds = await savedMidSettle();
    await act(async () => holds[0]!.settle(final));
    await pass();
    expect(box().value).toBe('');
  });

  it('nor with the next hold, which starts from the empty box', async () => {
    const holds = await savedMidSettle();
    await down();
    act(() => holds[1]!.hear('bread'));
    expect(box().value).toBe('bread');
    await act(async () => holds[0]!.settle('milk'));
    await pass();
    expect(box().value).toBe('bread');
  });
});

describe('a pause in a hold (the real recogniser path)', () => {
  it('loses no words: the recogniser ends by itself, starts again, and every word is in the box after the old text', async () => {
    render(<Form start="Todo:" />);
    await down();
    act(() => FakeRecognizer.instances.at(-1)!.hear('first the build'));
    await pass(90_000);
    await act(async () => FakeRecognizer.instances.at(-1)?.onend?.());
    await pass();
    act(() => FakeRecognizer.instances.at(-1)!.hear('then the tests'));
    expect(FakeRecognizer.instances).toHaveLength(2);
    expect(box().value).toBe('Todo: first the build then the tests');
    await up();
    expect(box().value).toBe('Todo: first the build then the tests');
  });
});

describe('whatever ends a hold, the shown words stay in the box', () => {
  const ends: { name: string; end: () => Promise<void> }[] = [
    {
      name: 'a release',
      end: () => up(),
    },
    {
      name: 'a slide off the mic',
      end: async () => {
        vi.spyOn(mic(), 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 44, bottom: 44, width: 44, height: 44, x: 0, y: 0, toJSON: () => ({}) });
        fireEvent.pointerMove(mic(), { clientX: 400, clientY: 10 });
        await pass();
        expect(mic().getAttribute('data-state')).toBe('slid');
        fireEvent.pointerUp(mic(), { clientX: 400, clientY: 10 });
        await pass();
        await pass();
      },
    },
    {
      name: 'the phone taking the touch',
      end: async () => {
        fireEvent.pointerCancel(mic());
        await pass();
      },
    },
    {
      name: 'the recogniser failing',
      end: async () => {
        await act(async () => FakeRecognizer.instances.at(-1)?.onerror?.({ error: 'audio-capture' }));
        await pass();
      },
    },
    {
      name: 'the page hidden',
      end: async () => {
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        await act(async () => document.dispatchEvent(new Event('visibilitychange')));
        await pass();
      },
    },
  ];

  for (const { name, end } of ends) {
    it(`${name}: the words heard stay, after what was there`, async () => {
      render(<Form start="Before." />);
      await down();
      act(() => FakeRecognizer.instances.at(-1)!.hear('what he said'));
      await pass(1000);
      expect(box().value).toBe('Before. what he said');
      await end();
      expect(box().value).toBe('Before. what he said');
      expect(mic().getAttribute('data-state')).toBe('idle');
    });
  }

  it('a recogniser failure also hands its reason to onNotice', async () => {
    const onNotice = vi.fn();
    render(<Form onNotice={onNotice} />);
    await down();
    act(() => FakeRecognizer.instances.at(-1)!.hear('words'));
    await act(async () => FakeRecognizer.instances.at(-1)?.onerror?.({ error: 'audio-capture' }));
    await pass();
    expect(onNotice).toHaveBeenLastCalledWith(expect.stringMatching(/No microphone was found\./));
    expect(box().value).toBe('words');
    // the next hold clears the notice
    await down();
    expect(onNotice).toHaveBeenLastCalledWith(undefined);
  });

  it('a hold that hears nothing leaves the box as it was', async () => {
    const transcriber = fakeTranscriber();
    render(<Form start="Same." transcriber={transcriber} />);
    await down();
    await up();
    expect(box().value).toBe('Same.');
  });
});

describe('it never sends and never saves', () => {
  it('inside a <form>: no submit, with a press, a release or a key', async () => {
    const transcriber = fakeTranscriber();
    const onSubmit = vi.fn((event: { preventDefault(): void }) => event.preventDefault());
    const onChange = vi.fn();
    render(
      <form onSubmit={onSubmit}>
        <Form transcriber={transcriber} onChange={onChange} />
      </form>,
    );
    expect(mic().getAttribute('type')).toBe('button');
    await down();
    act(() => transcriber.yields('send this'));
    await up();
    fireEvent.keyDown(mic(), { key: 'Enter' });
    await pass();
    act(() => transcriber.yields('and this'));
    fireEvent.keyUp(mic(), { key: 'Enter' });
    await pass();
    await pass();
    fireEvent.click(mic());
    expect(onSubmit).not.toHaveBeenCalled();
    // the only thing it did was change the box's text
    expect(onChange).toHaveBeenCalled();
    expect(box().value).toBe('send this and this');
  });
});

describe('the keyboard', () => {
  it.each([' ', 'Enter'])('%j held on the mic is a hold; letting the key up ends it', async (key) => {
    const transcriber = fakeTranscriber();
    render(<Form start="Hi" transcriber={transcriber} />);
    fireEvent.keyDown(mic(), { key });
    await pass();
    expect(transcriber.started).toBe(1);
    fireEvent.keyDown(mic(), { key, repeat: true });
    await pass();
    expect(transcriber.started).toBe(1);
    act(() => transcriber.yields('by key'));
    expect(box().value).toBe('Hi by key');
    fireEvent.keyUp(mic(), { key });
    await pass();
    await pass();
    expect(transcriber.stopped).toBe(true);
    expect(box().value).toBe('Hi by key');
  });
});

describe('with no speech support', () => {
  it('draws no mic and the box works as before (an unsupported transcriber)', () => {
    const onChange = vi.fn();
    const transcriber = { ...fakeTranscriber(), supported: () => false };
    const { container } = render(<Form start="typed" transcriber={transcriber} onChange={onChange} />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('.bk-composer__micfield')).toBeNull();
    fireEvent.change(box(), { target: { value: 'typed more' } });
    expect(box().value).toBe('typed more');
    expect(onChange).toHaveBeenCalledWith('typed more');
  });

  it('draws no mic in a browser with no recogniser at all', () => {
    vi.unstubAllGlobals();
    render(<Form />);
    expect(screen.queryByRole('button')).toBeNull();
    expect(box()).toBeTruthy();
  });
});

describe('two on one page', () => {
  it('only the held one gets the words', async () => {
    const transcriber = fakeTranscriber();
    const first = vi.fn();
    const second = vi.fn();
    render(
      <>
        <Form transcriber={transcriber} onChange={first} label="Hold to talk: first" />
        <Form transcriber={transcriber} onChange={second} label="Hold to talk: second" />
      </>,
    );
    await down(mic('Hold to talk: second'));
    act(() => transcriber.yields('for the second'));
    await up(mic('Hold to talk: second'));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenLastCalledWith('for the second');
    expect((screen.getAllByRole('textbox')[0] as HTMLInputElement).value).toBe('');
    expect((screen.getAllByRole('textbox')[1] as HTMLInputElement).value).toBe('for the second');
  });
});

describe('the mic itself', () => {
  it('has the kit’s class, a name, and the app’s class beside it', async () => {
    render(<Form transcriber={fakeTranscriber()} className="mine" />);
    expect(mic().className).toBe('bk-composer__micfield mine');
    expect(mic().getAttribute('data-state')).toBe('idle');
    await down();
    expect(mic().getAttribute('data-state')).toBe('listening');
  });

  it('a disabled field is a disabled button', () => {
    render(<Form transcriber={fakeTranscriber()} disabled />);
    expect((mic() as HTMLButtonElement).disabled).toBe(true);
  });

  it('hands lang, strictLang and appName to the recogniser', async () => {
    const transcriber = fakeTranscriber();
    render(<Form transcriber={transcriber} lang="el-GR" strictLang appName="Cairn" />);
    await down();
    expect(transcriber.options).toMatchObject({ lang: 'el-GR', strictLang: true, appName: 'Cairn' });
  });
});

// Real timers, the kit's microphone fake and no act(): act flushes React's effects before a press can land (mw-06ggew.27).
describe('two holds with no wait between them (the microphone fake)', () => {
  const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  let fake: MicFake;
  let acting: boolean | undefined;

  beforeEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    fake = installMic(globalThis, { openMs: 10 });
    acting = env.IS_REACT_ACT_ENVIRONMENT;
    env.IS_REACT_ACT_ENVIRONMENT = false;
  });

  afterEach(() => {
    env.IS_REACT_ACT_ENVIRONMENT = acting;
    fake.uninstall();
  });

  it('both put their words in the box, and the mic ends idle', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    const send = (type: string) => host.querySelector('button')!.dispatchEvent(new MouseEvent(type, { bubbles: true }));
    const state = () => host.querySelector('button')!.getAttribute('data-state');
    const value = () => host.querySelector('input')!.value;
    const word = fake.clip.transcript.split(' ')[0]!;
    // how many words are in by a release depends on the host's speed: what was shown then is what must stay
    const longerThan = (length: number) => vi.waitFor(() => expect(value().length).toBeGreaterThan(length), { timeout: 10_000, interval: 5 });
    // resolves in the microtask after the mic is drawn idle: after React's commit, before its passive effects
    const drawnIdle = () =>
      new Promise<void>((resolve, reject) => {
        const observer = new MutationObserver(() => {
          if (host.querySelector('button')?.getAttribute('data-state') !== 'idle') return;
          clearTimeout(late);
          observer.disconnect();
          resolve();
        });
        const late = setTimeout(() => {
          observer.disconnect();
          reject(new Error(`the mic never went idle: it is ${state()}`));
        }, 3000);
        observer.observe(host, { childList: true, subtree: true, attributes: true });
      });

    const drawn = drawnIdle();
    root.render(<Form />);
    await drawn;
    send('pointerdown');
    await longerThan(0);
    const first = value();
    const ended = drawnIdle();
    send('pointerup');
    await ended;
    send('pointerdown');
    await longerThan(first.length);
    const both = value();
    send('pointerup');
    await vi.waitFor(() => expect(state()).toBe('idle'), { timeout: 2000 });
    // the recogniser's last words have settled
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(first.startsWith(word)).toBe(true);
    expect(both.startsWith(`${first} ${word}`)).toBe(true);
    expect(value()).toBe(both);
    expect(state()).toBe('idle');
    expect(fake.recognitions).toHaveLength(2);
    root.unmount();
    host.remove();
  });
});

// The app gives the same MicField another draft's value and onChange while a hold, or its last words, are awaited (mw-06ggew.71).
describe('the app gives another draft during a hold', () => {
  type Draft = 'a' | 'b';

  /** One mic over two drafts the app keeps, `open` saying which draft's value and onChange it is given. */
  function Drafts({ open, transcriber, toA, toB, startB = 'Bee.' }: { open: Draft; transcriber: MicFieldProps['transcriber']; toA: (text: string) => void; toB: (text: string) => void; startB?: string }) {
    const [a, setA] = useState('Ay.');
    const [b, setB] = useState(startB);
    const change = (next: string) => {
      (open === 'a' ? setA : setB)(next);
      (open === 'a' ? toA : toB)(next);
    };
    return (
      <>
        <input aria-label="Notes" value={open === 'a' ? a : b} onChange={(e) => change(e.target.value)} />
        <MicField value={open === 'a' ? a : b} onChange={change} transcriber={transcriber} />
      </>
    );
  }

  function drafts(startB?: string) {
    const { transcriber, holds } = slowTranscriber();
    const toA = vi.fn();
    const toB = vi.fn();
    const props = { transcriber, toA, toB, ...(startB === undefined ? {} : { startB }) };
    const { rerender } = render(<Drafts open="a" {...props} />);
    const show = (open: Draft) => rerender(<Drafts open={open} {...props} />);
    const hear = (hold: number, words: string) => act(() => holds[hold]!.hear(words));
    const settle = async (hold: number, words: string) => {
      await act(async () => holds[hold]!.settle(words));
      await pass();
    };
    const givenToB = () => toB.mock.calls.map(([text]) => text as string);
    return { toA, givenToB, show, hear, settle };
  }

  it('while he holds: only the words heard since go to the other draft, and none of the first’s text', async () => {
    const { toA, givenToB, show, hear, settle } = drafts();
    await down();
    hear(0, 'one');
    show('b');
    hear(0, 'one two');
    expect(box().value).toBe('Bee. two');
    await up();
    await settle(0, 'one two three');
    expect(box().value).toBe('Bee. two three');
    expect(givenToB()).toEqual(['Bee. two', 'Bee. two three']);
    expect(toA.mock.calls).toEqual([['Ay. one']]);
    show('a');
    expect(box().value).toBe('Ay. one');
  });

  it('after the release, before the last words: the first’s shown words and text stay out of the other draft', async () => {
    const { givenToB, show, hear, settle } = drafts();
    await down();
    hear(0, 'one');
    await up();
    show('b');
    await settle(0, 'one two');
    expect(box().value).toBe('Bee. two');
    expect(givenToB()).toEqual(['Bee. two']);
  });

  it('before any word was shown: the words join the draft given by then', async () => {
    const { toA, givenToB, show, settle } = drafts();
    await down();
    await up();
    show('b');
    await settle(0, 'one');
    expect(givenToB()).toEqual(['Bee. one']);
    expect(toA).not.toHaveBeenCalled();
  });

  it('an empty other draft is not given the first’s text by the words that follow', async () => {
    const { givenToB, show, hear } = drafts('');
    await down();
    hear(0, 'one');
    show('b');
    hear(0, 'one two');
    expect(givenToB()).toEqual(['two']);
    await up();
  });

  it('held again on the other draft before the first hold’s last words are in', async () => {
    const { givenToB, show, hear, settle } = drafts();
    await down();
    hear(0, 'one');
    await up();
    show('b');
    await down();
    hear(1, 'three');
    expect(box().value).toBe('Bee. three');
    await settle(0, 'one two');
    expect(box().value).toBe('Bee. two three');
    await up();
    await settle(1, 'three');
    expect(box().value).toBe('Bee. two three');
    for (const text of givenToB()) expect(text).not.toMatch(/Ay|one/);
  });

  it('text he types while the last words are awaited is not overwritten', async () => {
    const { transcriber, holds } = slowTranscriber();
    render(<Form start="A." transcriber={transcriber} />);
    await down();
    act(() => holds[0]!.hear('one'));
    await up();
    fireEvent.change(box(), { target: { value: 'A. one, typed' } });
    await act(async () => holds[0]!.settle('one two'));
    await pass();
    expect(box().value).toBe('A. one, typed two');
  });

  it('a Save that empties the box while he holds does not bring the saved words back', async () => {
    const { transcriber, holds } = slowTranscriber();
    render(<Form transcriber={transcriber} />);
    await down();
    act(() => holds[0]!.hear('milk'));
    fireEvent.change(box(), { target: { value: '' } });
    act(() => holds[0]!.hear('milk eggs'));
    expect(box().value).toBe('eggs');
    await up();
  });
});

describe('an app that shows the new value late (mw-06ggew.71)', () => {
  it('is not taken for another box: the words are written once, after what was there', async () => {
    let show = () => {};
    function Late({ transcriber }: { transcriber: MicFieldProps['transcriber'] }) {
      const [text, setText] = useState('A.');
      const [waiting, setWaiting] = useState<string[]>([]);
      // shows the texts given to it one at a time, each when the test says
      show = () => {
        setText(waiting[0]!);
        setWaiting(waiting.slice(1));
      };
      return (
        <>
          <input aria-label="Notes" value={text} readOnly />
          <MicField value={text} onChange={(next) => setWaiting((all) => [...all, next])} transcriber={transcriber} />
        </>
      );
    }
    const transcriber = fakeTranscriber();
    render(<Late transcriber={transcriber} />);
    await down();
    act(() => transcriber.yields('one'));
    act(() => transcriber.yields('one two'));
    act(() => show());
    expect(box().value).toBe('A. one');
    act(() => transcriber.yields('one two three'));
    act(() => show());
    act(() => show());
    expect(box().value).toBe('A. one two three');
    await up();
  });
});
