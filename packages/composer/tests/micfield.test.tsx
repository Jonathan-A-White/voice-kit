// @vitest-environment jsdom
// MicField (mw-06ggew.23): a hold-to-talk microphone beside any single text box or text area in an app's own form. The words
// appear in the box as he speaks, added after what the box already holds; the field never sends and never saves; whatever
// ends a hold the shown words stay; no speech support, no mic. Run against the kit's speech fakes: the transcriber the test
// drives by hand, and the fake SpeechRecognition through the real listen path (pauses, failures).
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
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
