// @vitest-environment jsdom
// useTalk and TalkBar (mw-06ggew.3): the hold bar and its hook alone, for a caller with its own handler for the words
// (Lampas's Talk sheet, Reader, Welcome, LetterDrill). talk hold|tap|off from the same settings; Space/Enter held on the
// bar is a hold; holdDelayMs waits before listening starts; a slide off cancels and says so to onHoldEnd, its words handed on kept.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useEffect, useState } from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { browserSpeech, Composer, LATCH_MS, TalkBar, useTalk, type ComposerMessage, type ListenResult, type Transcriber } from '../src/index.js';
import { useBarPress } from '../src/useTalk.js';
import { clearInputs, FakeMediaRecorder, FakeMediaStream, FakeRecognizer, fakeTranscriber, installRecognizer } from './support/fakes.js';

const pass = (ms = 0) => act(() => vi.advanceTimersByTimeAsync(ms));

const BAR = /^(Hold to talk|Try again|Release to send|Tap to stop|Let go to keep it unsent|Starting the mic…)$/;
const bar = () => screen.getByRole('button', { name: BAR });

const BOX = { left: 0, top: 0, right: 300, bottom: 96, width: 300, height: 96, x: 0, y: 0, toJSON: () => ({}) };

async function down() {
  fireEvent.pointerDown(bar());
  await pass();
}
async function up() {
  fireEvent.pointerUp(bar(), { clientX: 10, clientY: 10 });
  await pass();
  await pass();
}
async function press(ms: number) {
  await down();
  await pass(ms);
  await up();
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

describe('TalkBar: a hold, the words go to onWords', () => {
  it('a hold hands the words to onWords on release, between onHoldStart and onHoldEnd', async () => {
    const transcriber = fakeTranscriber();
    const calls: string[] = [];
    render(
      <TalkBar
        transcriber={transcriber}
        onHoldStart={() => calls.push('start')}
        onHoldEnd={(end) => calls.push(`end:${end.cancelled}`)}
        onWords={(text) => calls.push(`words:${text}`)}
      />,
    );
    await down();
    expect(calls).toEqual(['start']);
    act(() => transcriber.open());
    act(() => transcriber.yields('what is grace'));
    await pass(100);
    expect(bar().textContent).toContain('Release to send');
    await up();
    expect(calls).toEqual(['start', 'end:false', 'words:what is grace']);
    expect(bar().textContent).toContain('Hold to talk');
  });

  it('labels are configurable', async () => {
    const transcriber = fakeTranscriber();
    render(<TalkBar transcriber={transcriber} onWords={() => {}} labels={{ hold: 'Hold to ask', release: 'Let go to ask' }} />);
    expect(screen.getByRole('button').textContent).toBe('Hold to ask');
    fireEvent.pointerDown(screen.getByRole('button'));
    await pass();
    act(() => transcriber.open());
    expect(screen.getByRole('button').textContent).toBe('Let go to ask');
  });

  it('has the Composer bar look: the class bk-composer__bar and a data-state', async () => {
    const transcriber = fakeTranscriber();
    render(<TalkBar transcriber={transcriber} onWords={() => {}} className="mine" />);
    expect(bar().className).toBe('bk-composer__bar mine');
    expect(bar().getAttribute('data-state')).toBe('idle');
    await down();
    expect(bar().getAttribute('data-state')).toBe('listening');
  });

  it('a disabled bar is a disabled button (the browser sends it no press)', () => {
    render(<TalkBar transcriber={fakeTranscriber()} onWords={() => {}} disabled />);
    expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('talk off', () => {
  it('renders nothing', () => {
    const { container } = render(<TalkBar settings={{ talk: 'off' }} transcriber={fakeTranscriber()} onWords={() => {}} />);
    expect(container.innerHTML).toBe('');
  });

  it('useTalk with talk off never starts a hold', async () => {
    const transcriber = fakeTranscriber();
    const { result } = renderHook(() => useTalk({ talk: 'off' }, { transcriber, onWords: () => {} }));
    expect(result.current.talk).toBe('off');
    await act(async () => {
      result.current.bar.onKeyDown({ key: ' ', repeat: false, preventDefault() {} } as never);
    });
    expect(transcriber.started).toBe(0);
  });
});

describe('talk tap, through useTalk', () => {
  it('a quick tap latches the mic on, the next tap stops it and the words go to onWords', async () => {
    const transcriber = fakeTranscriber();
    const onWords = vi.fn();
    const onHoldEnd = vi.fn();
    render(<TalkBar settings={{ talk: 'tap' }} transcriber={transcriber} onWords={onWords} onHoldEnd={onHoldEnd} />);
    await press(LATCH_MS - 50);
    expect(transcriber.started).toBe(1);
    expect(transcriber.stopped).toBe(false);
    act(() => transcriber.open());
    expect(bar().textContent).toContain('Tap to stop');
    expect(bar().getAttribute('data-state')).toBe('latched');
    act(() => transcriber.yields('keep it on'));
    await pass(5000);
    expect(transcriber.stopped).toBe(false);
    expect(onWords).not.toHaveBeenCalled();
    expect(onHoldEnd).not.toHaveBeenCalled();
    await press(50);
    expect(transcriber.stopped).toBe(true);
    expect(onWords).toHaveBeenCalledTimes(1);
    expect(onWords.mock.calls[0]![0]).toBe('keep it on');
    expect(onHoldEnd).toHaveBeenCalledWith({ cancelled: false, ended: 'release' });
    expect(bar().textContent).toContain('Hold to talk');
  });

  it('a press of LATCH_MS or longer is a hold: letting go stops it', async () => {
    const transcriber = fakeTranscriber();
    const onWords = vi.fn();
    render(<TalkBar settings={{ talk: 'tap' }} transcriber={transcriber} onWords={onWords} />);
    await down();
    act(() => transcriber.open());
    act(() => transcriber.yields('a long hold'));
    await pass(LATCH_MS);
    await up();
    expect(transcriber.stopped).toBe(true);
    expect(onWords.mock.calls[0]![0]).toBe('a long hold');
  });

  it('reads a 1 s hold as a hold when the wall clock steps back during it (mw-k4sekr.2)', async () => {
    const transcriber = fakeTranscriber();
    const onWords = vi.fn();
    render(<TalkBar settings={{ talk: 'tap' }} transcriber={transcriber} onWords={onWords} />);
    await down();
    act(() => transcriber.open());
    act(() => transcriber.yields('a long hold'));
    await pass(500);
    vi.setSystemTime(Date.now() - 3_600_000); // the host's clock corrected an hour back
    await pass(500);
    await up();
    expect(transcriber.stopped).toBe(true);
    expect(onWords.mock.calls[0]![0]).toBe('a long hold');
  });

  it('with talk hold a quick press never latches', async () => {
    const transcriber = fakeTranscriber();
    render(<TalkBar transcriber={transcriber} onWords={() => {}} />);
    await press(50);
    expect(transcriber.stopped).toBe(true);
  });
});

describe('talk tap: a listen that ends by itself unlatches (mw-06ggew.27)', () => {
  it('the bar goes idle, and the next quick tap latches a new listen', async () => {
    const transcriber = fakeTranscriber();
    render(<TalkBar settings={{ talk: 'tap' }} transcriber={transcriber} onWords={() => {}} />);
    await press(50);
    expect(bar().getAttribute('data-state')).toBe('latched');
    await act(async () => transcriber.fails({ kind: 'no-microphone', message: 'No microphone was found.' }));
    await pass();
    expect(bar().getAttribute('data-state')).toBe('idle');
    await press(50);
    expect(transcriber.started).toBe(2);
    expect(bar().getAttribute('data-state')).toBe('latched');
  });

  it('nothing stays latched: a listen the caller starts again without a press is not latched', () => {
    const { result, rerender } = renderHook(
      ({ listening }: { listening: boolean }) => useBarPress({ settings: { talk: 'tap' }, listening, onPress: () => {}, onRelease: () => {}, onAbort: () => {} }),
      { initialProps: { listening: false } },
    );
    act(() => result.current.handlers.onKeyDown({ key: ' ', preventDefault: () => {} } as never));
    rerender({ listening: true });
    act(() => result.current.handlers.onKeyUp({ key: ' ' } as never));
    expect(result.current.state).toBe('latched');
    rerender({ listening: false });
    rerender({ listening: true });
    expect(result.current.state).toBe('listening');
    expect(result.current.latched).toBe(false);
  });
});

describe('the keyboard', () => {
  it.each([' ', 'Enter'])('%j held on the focused bar is a hold; letting the key up sends', async (key) => {
    const transcriber = fakeTranscriber();
    const onWords = vi.fn();
    render(<TalkBar transcriber={transcriber} onWords={onWords} />);
    fireEvent.keyDown(bar(), { key });
    await pass();
    expect(transcriber.started).toBe(1);
    // a key that repeats while held is not a new press
    fireEvent.keyDown(bar(), { key, repeat: true });
    await pass();
    expect(transcriber.started).toBe(1);
    act(() => transcriber.open());
    act(() => transcriber.yields('by key'));
    fireEvent.keyUp(bar(), { key });
    await pass();
    await pass();
    expect(transcriber.stopped).toBe(true);
    expect(onWords.mock.calls[0]![0]).toBe('by key');
  });

  it('another key does nothing', async () => {
    const transcriber = fakeTranscriber();
    render(<TalkBar transcriber={transcriber} onWords={() => {}} />);
    fireEvent.keyDown(bar(), { key: 'a' });
    await pass();
    expect(transcriber.started).toBe(0);
  });
});

describe('holdDelayMs', () => {
  it('listening starts only after the delay; onHoldStart comes with it', async () => {
    const transcriber = fakeTranscriber();
    const onHoldStart = vi.fn();
    render(<TalkBar transcriber={transcriber} onWords={() => {}} holdDelayMs={500} onHoldStart={onHoldStart} />);
    await down();
    await pass(499);
    expect(transcriber.started).toBe(0);
    expect(onHoldStart).not.toHaveBeenCalled();
    await pass(1);
    expect(transcriber.started).toBe(1);
    expect(onHoldStart).toHaveBeenCalledTimes(1);
    expect(bar().getAttribute('data-state')).toBe('listening');
  });

  it('a press let go before the delay is no hold: nothing starts, nothing is called', async () => {
    const transcriber = fakeTranscriber();
    const onHoldStart = vi.fn();
    const onHoldEnd = vi.fn();
    const onWords = vi.fn();
    render(<TalkBar transcriber={transcriber} onWords={onWords} holdDelayMs={500} onHoldStart={onHoldStart} onHoldEnd={onHoldEnd} />);
    await press(300);
    await pass(1000);
    expect(transcriber.started).toBe(0);
    expect(onHoldStart).not.toHaveBeenCalled();
    expect(onHoldEnd).not.toHaveBeenCalled();
    expect(onWords).not.toHaveBeenCalled();
  });

  it('sliding off the bar before the delay is over cancels the wait', async () => {
    const transcriber = fakeTranscriber();
    render(<TalkBar transcriber={transcriber} onWords={() => {}} holdDelayMs={500} />);
    await down();
    vi.spyOn(bar(), 'getBoundingClientRect').mockReturnValue(BOX);
    fireEvent.pointerMove(bar(), { clientX: 600, clientY: 10 });
    await pass(1000);
    expect(transcriber.started).toBe(0);
  });

  it('the delay also holds for the keyboard', async () => {
    const transcriber = fakeTranscriber();
    render(<TalkBar transcriber={transcriber} onWords={() => {}} holdDelayMs={200} />);
    fireEvent.keyDown(bar(), { key: ' ' });
    await pass(100);
    expect(transcriber.started).toBe(0);
    await pass(100);
    expect(transcriber.started).toBe(1);
  });
});

describe('a slide off', () => {
  it('cancels: the mic is dropped, the words so far go to onWords kept (unsent, mw-06ggew.14) and onHoldEnd says cancelled', async () => {
    const transcriber = fakeTranscriber();
    const onWords = vi.fn();
    const onHoldEnd = vi.fn();
    render(<TalkBar transcriber={transcriber} onWords={onWords} onHoldEnd={onHoldEnd} />);
    await down();
    act(() => transcriber.open());
    act(() => transcriber.yields('never mind'));
    vi.spyOn(bar(), 'getBoundingClientRect').mockReturnValue(BOX);
    fireEvent.pointerMove(bar(), { clientX: 600, clientY: 10 });
    expect(bar().textContent).toContain('Let go to keep it unsent');
    expect(bar().getAttribute('data-state')).toBe('slid');
    fireEvent.pointerUp(bar(), { clientX: 600, clientY: 10 });
    await pass();
    expect(transcriber.aborted).toBe(true);
    expect(onWords).toHaveBeenCalledTimes(1);
    expect(onWords).toHaveBeenCalledWith('never mind', { status: 'kept', text: 'never mind', recording: undefined, ended: 'cancel' });
    expect(onHoldEnd).toHaveBeenCalledWith({ cancelled: true, ended: 'cancel' });
    expect(bar().textContent).toContain('Hold to talk');
  });

  it('sliding back on the bar before letting go is no slide off', async () => {
    const transcriber = fakeTranscriber();
    const onWords = vi.fn();
    render(<TalkBar transcriber={transcriber} onWords={onWords} />);
    await down();
    act(() => transcriber.open());
    act(() => transcriber.yields('still here'));
    vi.spyOn(bar(), 'getBoundingClientRect').mockReturnValue(BOX);
    fireEvent.pointerMove(bar(), { clientX: 600, clientY: 10 });
    fireEvent.pointerMove(bar(), { clientX: 100, clientY: 10 });
    await up();
    expect(onWords.mock.calls[0]![0]).toBe('still here');
  });

  it('the phone taking the touch (pointer cancel) is a cancel too', async () => {
    const transcriber = fakeTranscriber();
    const onHoldEnd = vi.fn();
    render(<TalkBar transcriber={transcriber} onWords={() => {}} onHoldEnd={onHoldEnd} />);
    await down();
    fireEvent.pointerCancel(bar());
    await pass();
    expect(transcriber.aborted).toBe(true);
    expect(onHoldEnd).toHaveBeenCalledWith({ cancelled: true, ended: 'cancel' });
  });
});

describe('a hold that cannot go on', () => {
  it('a hold that cannot start ends cancelled, so what onHoldStart paused is given back', async () => {
    const transcriber = fakeTranscriber();
    transcriber.start = () => ({ ok: false, error: { kind: 'not-supported', message: 'This phone cannot turn speech into text.' } });
    const calls: string[] = [];
    render(<TalkBar transcriber={transcriber} onWords={() => {}} onHoldStart={() => calls.push('start')} onHoldEnd={(end) => calls.push(`end:${end.cancelled}`)} />);
    await down();
    expect(calls).toEqual(['start', 'end:true']);
    expect(bar().textContent).toContain('Try again');
  });

  it('a hold that heard nothing ends without words', async () => {
    const transcriber = fakeTranscriber();
    const onWords = vi.fn();
    const onHoldEnd = vi.fn();
    render(<TalkBar transcriber={transcriber} onWords={onWords} onHoldEnd={onHoldEnd} />);
    await press(1000);
    expect(onWords).not.toHaveBeenCalled();
    expect(onHoldEnd).toHaveBeenCalledWith({ cancelled: false, ended: 'release' });
  });
});

describe('useTalk, drawn by the caller', () => {
  it('gives the words so far and the state, and TalkBar takes it as `talk`', async () => {
    const transcriber = fakeTranscriber();
    const onWords = vi.fn();
    function Sheet() {
      const talk = useTalk({}, { transcriber, onWords });
      return (
        <>
          <p data-testid="words">{talk.transcript}</p>
          <TalkBar talk={talk} />
        </>
      );
    }
    render(<Sheet />);
    await down();
    act(() => transcriber.open());
    act(() => transcriber.yields('live words'));
    expect(screen.getByTestId('words').textContent).toBe('live words');
    await up();
    expect(onWords.mock.calls[0]![0]).toBe('live words');
  });
});

describe('useTalk, strictLang (mw-fu7dqf.3)', () => {
  it('starts the transcriber with the language and the flag', async () => {
    const transcriber = fakeTranscriber();
    const { result } = renderHook(() => useTalk({}, { transcriber, lang: 'el-GR', strictLang: true, onWords: () => {} }));
    await act(async () => {
      result.current.bar.onPointerDown({ pointerId: 1, pointerType: 'touch', currentTarget: { setPointerCapture: () => {} } } as never);
      await pass();
    });
    expect(transcriber.options).toEqual(expect.objectContaining({ lang: 'el-GR', strictLang: true }));
  });

  it('a hold given no strictLang starts the transcriber without it', async () => {
    const transcriber = fakeTranscriber();
    render(<TalkBar transcriber={transcriber} onWords={() => {}} />);
    await down();
    expect(transcriber.options?.strictLang).toBeFalsy();
  });

  it("the hold's failure carries the kind, and the notice names the language", async () => {
    const transcriber = fakeTranscriber();
    function Sheet() {
      const talk = useTalk({}, { transcriber, lang: 'el-GR', strictLang: true, onWords: () => {} });
      return (
        <>
          <p data-testid="kind">{talk.failure?.kind ?? 'none'}</p>
          <p data-testid="notice">{talk.notice ?? ''}</p>
          <TalkBar talk={talk} />
        </>
      );
    }
    render(<Sheet />);
    expect(screen.getByTestId('kind').textContent).toBe('none');
    await down();
    act(() => transcriber.fails({ kind: 'language-not-supported', code: 'language-not-supported', message: 'This phone cannot take dictation in el-GR' }));
    await pass();
    expect(screen.getByTestId('kind').textContent).toBe('language-not-supported');
    expect(screen.getByTestId('notice').textContent).toContain('el-GR');
    // a fresh hold clears it
    await down();
    expect(screen.getByTestId('kind').textContent).toBe('none');
  });

  it('through the real browserSpeech, a phone with no el-GR ends the hold with the kind and never makes an en-US recogniser', async () => {
    class NoGreek extends FakeRecognizer {
      start(track?: { label: string }) {
        super.start(track);
        queueMicrotask(() => this.onerror?.({ error: 'language-not-supported' }));
      }
    }
    vi.stubGlobal('SpeechRecognition', NoGreek);
    const kinds: (string | undefined)[] = [];
    function Sheet() {
      const talk = useTalk({}, { transcriber: browserSpeech, lang: 'el-GR', strictLang: true, onWords: () => {} });
      kinds.push(talk.failure?.kind);
      return <TalkBar talk={talk} />;
    }
    render(<Sheet />);
    await down();
    await pass();
    await pass();
    expect(kinds.at(-1)).toBe('language-not-supported');
    expect(FakeRecognizer.instances.map((r) => r.lang)).toEqual(['el-GR', 'el-GR']);
  });
});

/** A transcriber whose holds are each their own and settle only when the test says, so an older one can settle after a newer one has begun. */
function slowTranscriber() {
  const takes: { hear(words: string): void; end(): void; settle(result?: ListenResult): Promise<void> }[] = [];
  const transcriber: Transcriber = {
    supported: () => true,
    start(options) {
      let resolve: (result: ListenResult) => void = () => {};
      const settled = new Promise<ListenResult>((done) => (resolve = done));
      takes.push({
        hear: (words) => act(() => options.onInterim?.(words)),
        end: () => act(() => options.onEnd?.()),
        settle: async (result = { ok: true, text: '', mode: 'on-device' }) => {
          resolve(result);
          await pass();
        },
      });
      return { ok: true, session: { mode: 'on-device', stop: () => settled, abort: () => {} } };
    },
  };
  return { transcriber, takes };
}

describe('a press before the last hold has settled (mw-06ggew.28)', () => {
  it('each hold hands on its own words, once', async () => {
    const { transcriber, takes } = slowTranscriber();
    const onWords = vi.fn();
    render(<TalkBar transcriber={transcriber} onWords={onWords} />);
    await down();
    takes[0]!.hear('one');
    await up();
    await down();
    takes[1]!.hear('two');
    await takes[0]!.settle();
    expect(onWords.mock.calls.map((call) => call[0])).toEqual(['one']);
    await up();
    await takes[1]!.settle({ ok: true, text: 'two', mode: 'on-device' });
    expect(onWords.mock.calls.map((call) => call[0])).toEqual(['one', 'two']);
  });

  it('the older hold keeps its words when nothing is heard yet in the newer one', async () => {
    const { transcriber, takes } = slowTranscriber();
    const onWords = vi.fn();
    render(<TalkBar transcriber={transcriber} onWords={onWords} />);
    await down();
    takes[0]!.hear('one');
    await up();
    await down();
    await takes[0]!.settle();
    expect(onWords.mock.calls.map((call) => call[0])).toEqual(['one']);
  });

  it.each<[string, ListenResult]>([
    ['nothing heard', { ok: true, text: '', mode: 'on-device' }],
    ['a failure', { ok: false, text: '', error: { kind: 'network', message: 'The network is gone.' } }],
    ['words with a stretch missed', { ok: true, text: 'one', mode: 'on-device', missed: true, missedNote: 'Part was missed.' }],
  ])('an older hold that settles with %s puts no notice or failure on the newer one', async (_, result) => {
    const { transcriber, takes } = slowTranscriber();
    function Sheet() {
      const talk = useTalk({}, { transcriber, onWords: () => {} });
      return (
        <>
          <p data-testid="notice">{talk.notice ?? 'none'}</p>
          <p data-testid="failure">{talk.failure?.kind ?? 'none'}</p>
          <TalkBar talk={talk} />
        </>
      );
    }
    render(<Sheet />);
    await down();
    await up();
    await down();
    await takes[0]!.settle(result);
    expect(screen.getByTestId('notice').textContent).toBe('none');
    expect(screen.getByTestId('failure').textContent).toBe('none');
  });

  it('a hold that ended by itself and settles late leaves the newer hold listening', async () => {
    const { transcriber, takes } = slowTranscriber();
    const onWords = vi.fn();
    render(<TalkBar transcriber={transcriber} onWords={onWords} />);
    await down();
    takes[0]!.hear('one');
    takes[0]!.end();
    await up();
    await down();
    await takes[0]!.settle();
    expect(onWords.mock.calls.map((call) => call[0])).toEqual(['one']);
    expect(bar().getAttribute('data-state')).toBe('listening');
    takes[1]!.hear('two');
    await up();
    await takes[1]!.settle();
    expect(onWords.mock.calls.map((call) => call[0])).toEqual(['one', 'two']);
  });
});

describe('the Composer, a press before the last hold has settled (mw-06ggew.28)', () => {
  const box = () => screen.queryByRole<HTMLTextAreaElement>('textbox')?.value;
  const heard = (text: string): ListenResult => ({ ok: true, text, mode: 'on-device' });

  /** Hold 1 hears 'one' and is let go; hold 2 is down on the bar, hold 1 not yet settled. */
  async function twoHolds(onSend: (text: string) => boolean | Promise<boolean>) {
    const { transcriber, takes } = slowTranscriber();
    render(<Composer transcriber={transcriber} onSend={(message) => onSend(message.text)} />);
    await down();
    takes[0]!.hear('one');
    await up();
    await down();
    return takes;
  }

  it('the bar stays under his finger when the older hold keeps its words, and the newer send leaves them', async () => {
    const onSend = vi.fn<(text: string) => boolean>(() => true);
    const takes = await twoHolds(onSend);
    const held = bar();
    await takes[0]!.settle();
    expect(held.isConnected).toBe(true);
    takes[1]!.hear('two');
    await up();
    await takes[1]!.settle(heard('two'));
    expect(onSend.mock.calls).toEqual([['two']]);
    expect(box()).toBe('one');
  });

  it('the older hold being sent leaves the words the newer one kept', async () => {
    const onSend = vi.fn<(text: string) => boolean>(() => true);
    const takes = await twoHolds(onSend);
    takes[1]!.hear('two');
    fireEvent.pointerCancel(bar());
    await pass();
    await takes[0]!.settle(heard('one'));
    expect(onSend.mock.calls).toEqual([['one']]);
    expect(box()).toBe('two');
  });

  it('the older hold that does not go is put before the words the newer one kept', async () => {
    const takes = await twoHolds(() => false);
    takes[1]!.hear('two');
    fireEvent.pointerCancel(bar());
    await pass();
    await takes[0]!.settle(heard('one'));
    expect(box()).toBe('one two');
  });

  it('the older send under way does not disable the bar he is holding', async () => {
    const takes = await twoHolds(() => new Promise<boolean>(() => {}));
    await takes[0]!.settle(heard('one'));
    expect((bar() as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('the Composer, two spoken sends under way at once (mw-06ggew.35)', () => {
  const waiting = [new File(['abc'], 'note.txt', { type: 'text/plain' })];
  const heard = (text: string): ListenResult => ({ ok: true, text, mode: 'on-device' });

  /** One file waits; hold 1 and hold 2 are both let go and settled, their sends answered only when the test says. */
  async function twoSends() {
    const { transcriber, takes } = slowTranscriber();
    const answers: ((went: boolean) => Promise<void>)[] = [];
    const onSend = vi.fn<(message: ComposerMessage) => Promise<boolean>>(
      () =>
        new Promise((resolve) => {
          answers.push(async (went) => {
            resolve(went);
            await pass();
          });
        }),
    );
    render(<Composer transcriber={transcriber} incomingFiles={waiting} onSend={onSend} />);
    await pass();
    await down();
    takes[0]!.hear('one');
    await up();
    await down();
    await takes[0]!.settle(heard('one'));
    takes[1]!.hear('two');
    await up();
    await takes[1]!.settle(heard('two'));
    const sentFiles = () => onSend.mock.calls.map(([message]) => [message.text, message.files.map((file) => file.name)]);
    return { answers, sentFiles };
  }

  describe('sends a waiting file once', () => {
    it('in the first send only', async () => {
      const { sentFiles } = await twoSends();
      expect(sentFiles()).toEqual([
        ['one', ['note.txt']],
        ['two', []],
      ]);
    });

    it('and keeps it in the row when the first send does not go', async () => {
      const { answers, sentFiles } = await twoSends();
      await answers[1]!(true);
      await answers[0]!(false);
      expect(screen.queryByText('note.txt')).not.toBeNull();
      expect(sentFiles()[1]).toEqual(['two', []]);
    });
  });

  it.each([
    ['first', 0, 1],
    ['second', 1, 0],
  ] as const)('stays busy when only the %s send has finished, until both are done', async (_, done, left) => {
    const { answers } = await twoSends();
    await answers[done]!(true);
    expect((bar() as HTMLButtonElement).disabled).toBe(true);
    await answers[left]!(true);
    expect((bar() as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('the Composer, what happens while a send is on its way (mw-06ggew.45)', () => {
  /** An onSend whose sends are answered only when the test says: true or false, or an Error it throws. */
  function heldSends() {
    const answers: ((went: boolean | Error) => Promise<void>)[] = [];
    const onSend = vi.fn<(message: ComposerMessage) => Promise<boolean>>(
      () =>
        new Promise((resolve, reject) => {
          answers.push(async (went) => {
            if (went instanceof Error) reject(went);
            else resolve(went);
            await pass();
          });
        }),
    );
    return { onSend, answers };
  }

  const field = () => screen.getByRole<HTMLTextAreaElement>('textbox');
  const type = (value: string) => fireEvent.change(field(), { target: { value } });
  const tapSend = async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await pass();
  };

  describe('a typed send keeps words added while it was on its way', () => {
    /** He types `first`, taps Send, the box then holds `meanwhile`, and the send goes. */
    async function typedSend(meanwhile: string | undefined, first = 'one') {
      const { onSend, answers } = heldSends();
      render(<Composer mode="type" transcriber={fakeTranscriber()} onSend={onSend} />);
      type(first);
      await tapSend();
      expect(field().disabled).toBe(false);
      if (meanwhile !== undefined) type(meanwhile);
      await answers[0]!(true);
      expect(onSend.mock.calls.map(([message]) => message.text)).toEqual(['one']);
    }

    it('takes out the sent words and leaves the rest', async () => {
      await typedSend('one two');
      expect(field().value).toBe('two');
    });

    it('takes out what the box held, spaces and all', async () => {
      await typedSend('one two', 'one ');
      expect(field().value).toBe('two');
    });

    it('empties the box when nothing was typed meanwhile', async () => {
      await typedSend(undefined);
      expect(field().value).toBe('');
    });

    it('leaves the box as it is when the sent words themselves were changed', async () => {
      await typedSend('once');
      expect(field().value).toBe('once');
    });

    it('when the app holds the text', async () => {
      const { onSend, answers } = heldSends();
      const heard: string[] = [];
      function App() {
        const [draft, setDraft] = useState('');
        return (
          <Composer
            mode="type"
            transcriber={fakeTranscriber()}
            onSend={onSend}
            text={draft}
            onTextChange={(next) => {
              heard.push(next);
              setDraft(next);
            }}
          />
        );
      }
      render(<App />);
      type('one');
      await tapSend();
      type('one two');
      await answers[0]!(true);
      expect(field().value).toBe('two');
      expect(heard.at(-1)).toBe('two');
    });
  });

  describe('the kept note, after a typed send that leaves words (mw-06ggew.48)', () => {
    const note = () => screen.queryByText('Kept what you said: tap Send.');

    it('goes with the kept words that were sent, and does not stand over words typed meanwhile', async () => {
      const { transcriber, takes } = slowTranscriber();
      const { onSend, answers } = heldSends();
      render(<Composer transcriber={transcriber} settings={{ send: 'button' }} onSend={onSend} />);
      await down();
      takes[0]!.hear('one');
      await up();
      await takes[0]!.settle({ ok: true, text: 'one', mode: 'on-device' });
      expect(note()).not.toBeNull();
      await tapSend();
      type('one two');
      await answers[0]!(true);
      expect(field().value).toBe('two');
      expect(note()).toBeNull();
    });

    it('stays when a hold kept words while the send was on its way', async () => {
      const { transcriber, takes } = slowTranscriber();
      const { onSend, answers } = heldSends();
      render(<Composer transcriber={transcriber} settings={{ send: 'button' }} onSend={onSend} />);
      await down();
      takes[0]!.hear('one');
      await up();
      fireEvent.click(screen.getByRole('button', { name: 'Type a message' }));
      type('typed');
      await tapSend();
      await takes[0]!.settle({ ok: true, text: 'one', mode: 'on-device' });
      await answers[0]!(true);
      expect(field().value).toBe('one');
      expect(note()).not.toBeNull();
    });
  });

  describe("the 'speak' layout, after a typed send (mw-06ggew.48)", () => {
    /** The bar first; he chooses to type, sends 'one', the box then holds `meanwhile`, and the send goes. */
    async function typedFromBar(meanwhile?: string) {
      const { onSend, answers } = heldSends();
      render(<Composer open="bar" transcriber={fakeTranscriber()} onSend={onSend} />);
      fireEvent.click(screen.getByRole('button', { name: 'Type a message' }));
      type('one');
      await tapSend();
      if (meanwhile !== undefined) type(meanwhile);
      await answers[0]!(true);
    }

    it('keeps the box when words are left and he then clears it', async () => {
      await typedFromBar('one two');
      expect(field().value).toBe('two');
      type('');
      expect(screen.queryByRole('textbox')).not.toBeNull();
      expect(screen.queryByRole('button', { name: BAR })).toBeNull();
    });

    it('goes back to the bar when the box is empty', async () => {
      await typedFromBar();
      expect(screen.queryByRole('textbox')).toBeNull();
      expect(screen.queryByRole('button', { name: BAR })).not.toBeNull();
    });
  });

  it('keeps the notice of an older send that did not go', async () => {
    const { transcriber, takes } = slowTranscriber();
    const { onSend, answers } = heldSends();
    render(<Composer transcriber={transcriber} onSend={onSend} />);
    const heard = (text: string): ListenResult => ({ ok: true, text, mode: 'on-device' });
    await down();
    takes[0]!.hear('one');
    await up();
    await down();
    await takes[0]!.settle(heard('one'));
    takes[1]!.hear('two');
    await up();
    await takes[1]!.settle(heard('two'));
    await answers[0]!(new Error('Could not send.'));
    expect(screen.getByRole('alert').textContent).toBe('Could not send.');
    await answers[1]!(true);
    expect(screen.queryByRole('alert')?.textContent).toBe('Could not send.');
    // the next send, begun after the notice was said, goes and clears it
    await tapSend();
    await answers[2]!(true);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the word that the voice note was refused, said as the send began', async () => {
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    vi.stubGlobal('MediaStream', FakeMediaStream);
    const getUserMedia = () => Promise.resolve(new FakeMediaStream([{ stop: () => {} }]));
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true, writable: true });
    const transcriber = fakeTranscriber();
    render(
      <Composer
        transcriber={transcriber}
        recordVoice
        refuseFile={(file) => (file.type.startsWith('audio/') ? 'Too big.' : undefined)}
        onSend={() => true}
      />,
    );
    await down();
    act(() => transcriber.open());
    act(() => transcriber.yields('one'));
    await up();
    expect(screen.queryByRole('alert')?.textContent).toBe('Too big. The words went without the voice note.');
  });

  describe('the kept note, the layout and the box, after what he or the app does (mw-06ggew.53)', () => {
    const KEPT = 'Kept what you said: tap Send.';
    const note = () => screen.queryByText(KEPT);
    const noBar = () => screen.queryByRole('button', { name: BAR });

    /** A hold, send by button, heard 'one' and settled: the words are kept in the box. */
    async function keepOne(app: (transcriber: Transcriber) => React.ReactElement) {
      const { transcriber, takes } = slowTranscriber();
      render(app(transcriber));
      await down();
      takes[0]!.hear('one');
      await up();
      await takes[0]!.settle({ ok: true, text: 'one', mode: 'on-device' });
    }

    /** An app that owns the box's words, with a button of its own that clears them. */
    function OwnDraft({ transcriber }: { transcriber: Transcriber }) {
      const [draft, setDraft] = useState('');
      return (
        <>
          <button type="button" onClick={() => setDraft('')}>
            app clears
          </button>
          <Composer transcriber={transcriber} settings={{ send: 'button' }} onSend={() => true} text={draft} onTextChange={setDraft} />
        </>
      );
    }

    it('a hold that keeps words into an empty box shows the note', async () => {
      await keepOne((transcriber) => <Composer transcriber={transcriber} settings={{ send: 'button' }} onSend={() => true} />);
      expect(field().value).toBe('one');
      expect(note()).not.toBeNull();
    });

    it('ends the kept note when he clears the box, so it does not stand over words he types', async () => {
      await keepOne((transcriber) => <Composer transcriber={transcriber} settings={{ send: 'button' }} onSend={() => true} />);
      type('');
      type('mine');
      expect(note()).toBeNull();
    });

    it('ends the kept note when the app clears its own text', async () => {
      await keepOne((transcriber) => <OwnDraft transcriber={transcriber} />);
      expect(note()).not.toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'app clears' }));
      type('mine');
      expect(note()).toBeNull();
    });

    it("does not end the note of a newer hold whose words the app's store has not given back yet", async () => {
      const { transcriber, takes } = slowTranscriber();
      const { onSend, answers } = heldSends();
      function SlowStore() {
        const [draft, setDraft] = useState('');
        return <Composer transcriber={transcriber} onSend={onSend} text={draft} onTextChange={(next) => setTimeout(() => setDraft(next), 100)} />;
      }
      render(<SlowStore />);
      await down();
      takes[0]!.hear('one');
      await up();
      await down();
      await takes[0]!.settle({ ok: true, text: 'one', mode: 'on-device' });
      takes[1]!.hear('two');
      fireEvent.pointerCancel(bar());
      await pass();
      await answers[0]!(true);
      await pass(100);
      expect(field().value).toBe('two');
      expect(note()).not.toBeNull();
    });

    it.each([
      ['box', 'bar'],
      ['bar', 'box'],
    ] as const)("after a typed send the app's new layout stands: '%s' changed to '%s' while it was on its way", async (from, to) => {
      const { onSend, answers } = heldSends();
      const transcriber = fakeTranscriber();
      const composer = (open: 'bar' | 'box') => <Composer open={open} transcriber={transcriber} onSend={onSend} />;
      const { rerender } = render(composer(from));
      if (from === 'bar') fireEvent.click(screen.getByRole('button', { name: 'Type a message' }));
      type('one');
      await tapSend();
      rerender(composer(to));
      await answers[0]!(true);
      expect(screen.queryByRole('textbox') === null).toBe(to === 'bar');
      expect(noBar() === null).toBe(to === 'box');
    });

    it('keeps the box when he clears the words it opened with (initialText)', () => {
      render(<Composer open="bar" initialText="draft" transcriber={fakeTranscriber()} onSend={() => true} />);
      type('');
      expect(screen.queryByRole('textbox')).not.toBeNull();
      expect(noBar()).toBeNull();
    });

    it("keeps the box when he clears the app's words that arrived after it opened", async () => {
      function Restoring() {
        const [draft, setDraft] = useState('');
        useEffect(() => {
          setTimeout(() => setDraft('restored'), 100);
        }, []);
        return <Composer open="bar" transcriber={fakeTranscriber()} onSend={() => true} text={draft} onTextChange={setDraft} />;
      }
      render(<Restoring />);
      await pass(100);
      expect(field().value).toBe('restored');
      type('');
      expect(screen.queryByRole('textbox')).not.toBeNull();
      expect(noBar()).toBeNull();
    });

    it("keeps the box when the app changes to 'bar' while there are words, and he then clears them", () => {
      const transcriber = fakeTranscriber();
      const composer = (open: 'bar' | 'box') => <Composer open={open} transcriber={transcriber} onSend={() => true} />;
      const { rerender } = render(composer('box'));
      type('words');
      rerender(composer('bar'));
      type('');
      expect(screen.queryByRole('textbox')).not.toBeNull();
      expect(noBar()).toBeNull();
    });

    it('the mic button still brings the bar out', () => {
      render(<Composer open="box" transcriber={fakeTranscriber()} onSend={() => true} />);
      fireEvent.click(screen.getByRole('button', { name: 'Speak a message' }));
      expect(noBar()).not.toBeNull();
    });

    it('opens on the bar when it opens empty with the bar first', () => {
      render(<Composer open="bar" transcriber={fakeTranscriber()} onSend={() => true} />);
      expect(noBar()).not.toBeNull();
      expect(screen.queryByRole('textbox')).toBeNull();
    });
  });

  describe('what he or the app does while a send waits is what counts (mw-06ggew.60)', () => {
    /** The reading of a voice note waits until the test says; other files are read at once. */
    function heldVoiceRead() {
      vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
      vi.stubGlobal('MediaStream', FakeMediaStream);
      const getUserMedia = () => Promise.resolve(new FakeMediaStream([{ stop: () => {} }]));
      Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true, writable: true });
      const read = Blob.prototype.arrayBuffer;
      const waiting: (() => void)[] = [];
      vi.spyOn(Blob.prototype, 'arrayBuffer').mockImplementation(function (this: Blob) {
        if (!this.type.startsWith('audio/')) return read.call(this);
        return new Promise((resolve) => waiting.push(() => resolve(new ArrayBuffer(3))));
      });
      return {
        waiting,
        finish: async () => {
          waiting.shift()!();
          await pass();
          await pass();
        },
      };
    }

    const attach = async (container: HTMLElement, ...names: string[]) => {
      const files = names.map((name) => new File(['x'], name, { type: 'text/plain' }));
      fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files } });
      // each file's bytes are read for real, off the fake clock
      await vi.waitFor(() => expect(screen.getByRole('group', { name: 'To send' })).not.toBeNull());
    };

    /** A hold that heard `words` and was let go. */
    async function say(transcriber: ReturnType<typeof fakeTranscriber>, words: string) {
      await down();
      act(() => transcriber.open());
      act(() => transcriber.yields(words));
      await up();
    }

    it('a file removed while the voice note is read is not sent', async () => {
      const voice = heldVoiceRead();
      const transcriber = fakeTranscriber();
      const onSend = vi.fn<(message: ComposerMessage) => boolean>(() => true);
      const { container } = render(<Composer transcriber={transcriber} settings={{ attach: true, voiceNote: true }} onSend={onSend} />);
      await attach(container, 'a.txt');
      await say(transcriber, 'one');
      expect(voice.waiting).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: 'Remove a.txt' }));
      await voice.finish();
      expect(onSend.mock.calls.map(([message]) => message.files.map((file) => file.type))).toEqual([['audio/webm']]);
    });

    it.each([
      ['the app says sendBlocked', { sendBlocked: true }],
      ["the app changes send to 'button'", { settings: { voiceNote: true, send: 'button' as const } }],
    ])('keeps the words in the box and sends nothing when %s while the voice note is read', async (_, change) => {
      const voice = heldVoiceRead();
      const transcriber = fakeTranscriber();
      const onSend = vi.fn(() => true);
      const composer = (more: object) => <Composer transcriber={transcriber} settings={{ voiceNote: true }} onSend={onSend} {...more} />;
      const { rerender } = render(composer({}));
      await say(transcriber, 'one');
      rerender(composer(change));
      await voice.finish();
      expect(onSend).not.toHaveBeenCalled();
      expect(field().value).toBe('one');
      expect(screen.getByRole('group', { name: 'To send' }).textContent).toContain('Voice note');
    });

    it('sends through the onSend the app gives by then, as it reads sendBlocked by then', async () => {
      const voice = heldVoiceRead();
      const transcriber = fakeTranscriber();
      const notReady = vi.fn(() => true);
      const ready = vi.fn(() => true);
      const composer = (onSend: () => boolean, sendBlocked: boolean) => (
        <Composer transcriber={transcriber} settings={{ voiceNote: true }} onSend={onSend} sendBlocked={sendBlocked} />
      );
      const { rerender } = render(composer(notReady, true));
      await say(transcriber, 'one');
      rerender(composer(ready, false));
      await voice.finish();
      expect(notReady).not.toHaveBeenCalled();
      expect(ready).toHaveBeenCalledTimes(1);
    });

    /** An app with two drafts, each with an onTextChange of its own; `written` is what each was told. */
    function twoDrafts(props: Partial<Parameters<typeof Composer>[0]> & Pick<Parameters<typeof Composer>[0], 'onSend'>) {
      const written = { a: [] as string[], b: [] as string[] };
      const composer = (draft: 'a' | 'b', text: string) => <Composer {...props} text={text} onTextChange={(next) => written[draft].push(next)} />;
      return { written, composer };
    }

    it.each([
      ['false', false],
      ['throws', new Error('Could not send.')],
    ] as const)('a spoken send that fails (%s) after the app gave another draft never writes it into the first', async (_, answer) => {
      const transcriber = fakeTranscriber();
      const { onSend, answers } = heldSends();
      const { written, composer } = twoDrafts({ transcriber, onSend });
      const { rerender } = render(composer('a', ''));
      await say(transcriber, 'one');
      rerender(composer('b', 'other draft'));
      await answers[0]!(answer);
      expect(written.a).toEqual([]);
      expect(written.b).toEqual(['one other draft']);
    });

    it('words kept unsent after the app gave another draft, while the voice note is read, never write it into the first', async () => {
      const voice = heldVoiceRead();
      const transcriber = fakeTranscriber();
      const { written, composer } = twoDrafts({ transcriber, settings: { voiceNote: true }, sendBlocked: true, onSend: () => true });
      const { rerender } = render(composer('a', ''));
      await say(transcriber, 'one');
      rerender(composer('b', 'other draft'));
      await voice.finish();
      expect(written.a).toEqual([]);
      expect(written.b).toEqual(['other draft one']);
    });

    it('a typed send that goes after the app gave another draft never writes it into the first', async () => {
      const { onSend, answers } = heldSends();
      const { written, composer } = twoDrafts({ mode: 'type', transcriber: fakeTranscriber(), onSend });
      const { rerender } = render(composer('a', 'one'));
      await tapSend();
      rerender(composer('b', 'one more, in the other draft'));
      await answers[0]!(true);
      expect(written.a).toEqual([]);
    });

    it('says a failed send to the onNotice the app gives by then', async () => {
      const { onSend, answers } = heldSends();
      const first = vi.fn();
      const second = vi.fn();
      const composer = (onNotice: (message: string) => void) => (
        <Composer mode="type" transcriber={fakeTranscriber()} onSend={onSend} onNotice={onNotice} />
      );
      const { rerender } = render(composer(first));
      type('one');
      await tapSend();
      rerender(composer(second));
      await answers[0]!(new Error('Could not send.'));
      expect(first).not.toHaveBeenCalled();
      expect(second).toHaveBeenCalledWith('Could not send.');
    });

    it('asks the refuseFile the app gives by then of a file added after another was read', async () => {
      const composer = (refuseFile?: () => string) => (
        <Composer transcriber={fakeTranscriber()} settings={{ attach: true }} onSend={() => true} refuseFile={refuseFile} />
      );
      const { container, rerender } = render(composer());
      const files = ['a.txt', 'b.txt'].map((name) => new File(['x'], name, { type: 'text/plain' }));
      fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files } });
      // the first is still being read
      rerender(composer(() => 'No more files.'));
      await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Remove a.txt' })).not.toBeNull());
      expect(screen.queryByRole('button', { name: 'Remove b.txt' })).toBeNull();
      expect(screen.getByRole('alert').textContent).toBe('No more files.');
    });
  });
});
