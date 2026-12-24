// MicField.tsx (mw-06ggew.23) — a hold-to-talk microphone beside any single text box or text area in an app's own form (a Trade
// Tracker entry, a Cairn note). The app keeps its own input or textarea, with its label, name and look; MicField takes the box's
// text and a change callback and draws only the mic. Hold it and the words appear in the box as he speaks, added after what the box
// already held (never replacing it). It never sends and never saves, and submits no form: the box's own Save or Send does.
// Whatever ends a hold (a release, a slide off, the phone taking the touch, the recogniser failing, the page hidden), the words on
// the screen stay in the box. The app can give it another box while a hold or its last words are awaited (another draft, a Save,
// his typing): what was already shown stays where it was written, and only what is heard from then goes into the box as it is now
// (mw-06ggew.71). It is useTalk's hold (the Composer's: pauses are carried across by listen.ts) with the press and
// the keys (Space, Enter held on the mic) of TalkBar. With no speech support in the browser nothing is drawn.
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { Icon } from './icons.js';
import type { ComposerSettings } from './settings.js';
import type { Transcriber } from './transcriber.js';
import { useTalk } from './useTalk.js';

export interface MicFieldProps {
  /** The box's text now, as the app holds it (a controlled input or textarea's value). */
  value: string;
  /** The box's text with the words heard added after it: set it as the box's value, as typing does. Called as he speaks and once more as the hold ends. */
  onChange: (text: string) => void;
  /** The mic's name for a screen reader; 'Hold to talk' unless given (name each one when a page has several, 'Hold to talk: Notes'). */
  label?: string;
  /** The language to listen for (`'el-GR'`); the page's own when not given. */
  lang?: string;
  /** Hear `lang` or nothing: never walk on to en-US or the browser's default language (see strictLang under Hearing one language only). */
  strictLang?: boolean;
  /** The app's name, for the messages that say how to allow the microphone. */
  appName?: string;
  /** Why a hold could not start or went wrong, worded for him ('Allow the microphone ...'), or undefined once the next hold begins: show it beside the box. */
  onNotice?: (notice: string | undefined) => void;
  /** Nothing can be held (the box is read-only or busy). */
  disabled?: boolean;
  className?: string;
  /** The mic's settings: talk 'hold' (the default) or 'tap' (a quick tap keeps the mic on, the next stops it); 'off' draws no mic. */
  settings?: Partial<ComposerSettings>;
  /** How audio becomes text: the browser's recogniser unless given (transcriber.ts). */
  transcriber?: Transcriber;
}

/** One hold's words, as far as they are known, and which hold they are (HoldEnd's `hold`). */
interface Said {
  hold: number;
  words: string;
  /** How many of its first words went into a box the app has changed since: they are not written again. */
  gone: number;
}

const split = (words: string): string[] => words.trim().split(/\s+/).filter(Boolean);

/** The words heard added after what the box held: one space between them unless the box is empty or already ends in white space. */
function appended(base: string, words: string): string {
  const said = words.trim();
  if (!said) return base;
  return !base || /\s$/.test(base) ? base + said : `${base} ${said}`;
}

export function MicField({ value, onChange, label = 'Hold to talk', lang, strictLang, appName, onNotice, disabled = false, className, settings, transcriber }: MicFieldProps) {
  const latest = useRef({ value, onChange, onNotice });
  latest.current = { value, onChange, onNotice };

  // The box is what it held before the hold (or what the app last made of it), then the words of each hold in turn. More than one
  // hold is in play when he presses again before the recogniser has settled the last one: `open` are those not yet ended, oldest first.
  // `written` are the texts given to onChange that the app may still be coming to show.
  const run = useRef<{ base: string; written: string[]; holds: Said[]; open: Said[]; ending?: Said }>({ base: value, written: [], holds: [], open: [] });
  // how many holds have begun: the number HoldEnd gives the same hold
  const begun = useRef(0);

  const write = useCallback(() => {
    const unwritten = (hold: Said) => (hold.gone ? split(hold.words).slice(hold.gone).join(' ') : hold.words);
    const next = run.current.holds.reduce((text, hold) => appended(text, unwritten(hold)), run.current.base);
    if (next === latest.current.value) return;
    run.current.written.push(next);
    latest.current.onChange(next);
  }, []);

  // A new value that was not written here is the app's: another draft, a Save that emptied the box, or his typing. MicField cannot
  // tell which, so the box as it is now is what the words go after, and those already shown are left out. A layout effect, so it is
  // taken in before the words of the same draw are written.
  useLayoutEffect(() => {
    const now = run.current;
    const at = now.written.indexOf(value);
    if (at >= 0) {
      // the app has come to this one: the ones before it are no longer expected
      now.written.splice(0, at);
      return;
    }
    now.base = value;
    now.written = [];
    for (const hold of now.holds) hold.gone = split(hold.words).length;
  }, [value]);

  const talk = useTalk(settings, {
    transcriber,
    lang,
    strictLang,
    appName,
    onHoldStart: () => {
      const now = run.current;
      // no hold still awaited, or the box emptied since: start again from the box as it is, typing since the last hold and all
      if (now.open.length === 0 || !latest.current.value) {
        now.base = latest.current.value;
        now.written = [];
        now.holds = [];
      }
      begun.current += 1;
      const hold = { hold: begun.current, words: '', gone: 0 };
      now.holds.push(hold);
      now.open.push(hold);
    },
    // called just before that hold's onWords. With more than one open it says which: an older one can end after a newer one has begun
    onHoldEnd: ({ hold }) => {
      const at = hold === undefined ? 0 : run.current.open.findIndex((said) => said.hold === hold);
      run.current.ending = at < 0 ? undefined : run.current.open.splice(at, 1)[0];
    },
    // every hold's words, however it ended: a release settles them, any other end keeps the words heard so far
    onWords: (words) => {
      const hold = run.current.ending;
      if (!hold) return;
      // Nothing new to show, or the words shown are gone with the box emptied since (the app's own Save while the recogniser
      // was still settling): the box is left as it is, so what was saved does not come back into it.
      const shown = hold.words.trim();
      if (shown && (shown === words.trim() || !latest.current.value)) return;
      hold.words = words;
      write();
    },
  });

  // the words so far, as they are heard: they are the newest hold's
  const { listening, transcript } = talk;
  useEffect(() => {
    const hold = run.current.open.at(-1);
    if (!listening || !hold || !transcript.trim()) return;
    hold.words = transcript;
    write();
  }, [listening, transcript, write]);

  // the notice goes to the app when it changes, not on mount
  const said = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (talk.notice === said.current) return;
    said.current = talk.notice;
    latest.current.onNotice?.(talk.notice);
  }, [talk.notice]);

  if (!talk.supported || talk.talk === 'off') return null;
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      {...talk.bar}
      data-state={talk.state}
      className={className ? `bk-composer__micfield ${className}` : 'bk-composer__micfield'}
    >
      <Icon name="mic" size={22} />
    </button>
  );
}
