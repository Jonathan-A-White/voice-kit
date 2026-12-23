// MicField.tsx (mw-06ggew.23) — a hold-to-talk microphone beside any single text box or text area in an app's own form (a Trade
// Tracker entry, a Cairn note). The app keeps its own input or textarea, with its label, name and look; MicField takes the box's
// text and a change callback and draws only the mic. Hold it and the words appear in the box as he speaks, added after what the box
// already held (never replacing it). It never sends and never saves, and submits no form: the box's own Save or Send does.
// Whatever ends a hold (a release, a slide off, the phone taking the touch, the recogniser failing, the page hidden), the words on
// the screen stay in the box. It is useTalk's hold (the Composer's: pauses are carried across by listen.ts) with the press and
// the keys (Space, Enter held on the mic) of TalkBar. With no speech support in the browser nothing is drawn.
import { useCallback, useEffect, useRef } from 'react';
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

/** The words heard added after what the box held: one space between them unless the box is empty or already ends in white space. */
function appended(base: string, words: string): string {
  const said = words.trim();
  if (!said) return base;
  return !base || /\s$/.test(base) ? base + said : `${base} ${said}`;
}

export function MicField({ value, onChange, label = 'Hold to talk', lang, strictLang, appName, onNotice, disabled = false, className, settings, transcriber }: MicFieldProps) {
  // What the box held when this hold began: the words heard are added after it, however the box changed since.
  const base = useRef(value);
  const latest = useRef({ value, onChange, onNotice });
  latest.current = { value, onChange, onNotice };

  const put = useCallback((words: string) => {
    const next = appended(base.current, words);
    if (next !== latest.current.value) latest.current.onChange(next);
  }, []);

  const talk = useTalk(settings, {
    transcriber,
    lang,
    strictLang,
    appName,
    onHoldStart: () => {
      base.current = latest.current.value;
    },
    // every hold's words, however it ended: a release settles them, any other end keeps the words heard so far
    onWords: (words) => put(words),
  });

  // the words so far, as they are heard
  const { listening, transcript } = talk;
  useEffect(() => {
    if (listening && transcript.trim()) put(transcript);
  }, [listening, transcript, put]);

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
