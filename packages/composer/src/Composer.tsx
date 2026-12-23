// Composer.tsx (lifted from Postern's src/cockpit/Composer.tsx) — how he says something to the app: words he speaks
// or types, and, when the app allows them, files from the picker, a photo from the camera, a paste or a drop. All the
// files go as one message, the words its caption, through the app's onSend.
// With something attached and nothing typed, a Send arrow stands beside the bar and one tap sends the files with
// no words (mw-jtzpw0.9); the bar stays the big button and does not move.
// The bar holds through useBarHold (useHold.ts), the one hold useTalk runs too (mw-06ggew.14), with onHoldStart and onHoldEnd around it.
// The hold-to-talk bar: hold it and the words stream on screen, let go and the words, the voice note (when the
// app asks for one) and whatever is attached go as one message; slide off the bar first and nothing goes.
// Whatever ends a hold without sending it (a slide off, the phone taking the touch, the app hidden, the recogniser
// failing or ending by itself and not starting again, a release it settles with no words) leaves the words heard so far in the box, unsent, saying
// 'Kept what you said: tap Send.' (mw-f7gmps.3). A hold that ends with a notice and no words (the recogniser failed by
// every route, nothing was heard) shows the notice above the bar, and the bar says 'Try again': a hold on it is a fresh
// one, every route untried (mw-hgtlf5.1).
// ONE settings object drives it (mw-06ggew.2, settings.ts): talk 'hold' | 'tap' | 'off' (tap: a quick tap keeps the mic on and
// the next tap stops it), send 'release' | 'button' (button: letting go puts the words in the box for him to fix, and
// Send sends them), type, attach, camera, voiceNote and lang. The props that came before it (mode, attach, camera,
// recordVoice, lang) are its fallbacks; resolveSettings is the one place either is read.
// mode 'speak' is Postern's layout: the big bar first, attach, camera and 'Type a message' quiet below it, and the
// text box once he chooses to type or a hold leaves words in it. mode 'type' puts the text box and Send first with a
// small mic that brings the bar out. `open` ('bar' | 'box') says which of the two shows first in either layout (Postern opens
// 'speak' on the box, the mic standing in for Send).
// The app plugs its own features in through extension points, all additive (mw-06ggew.12): text + onTextChange (the app owns the box's
// words: drafts, saved prompts), onKeyDown (before Enter), fieldOverlay (a node laid over the box), sendBlocked, renderSend and
// canSendEmpty (Send), incomingFiles (files that arrive after mount), onFileTap (a waiting file tapped), maxLength with a live count
// and minRows. Drafts, prompts, quotes and a file viewer stay the app's; these are only the ways in.
// The app passes what is its own: how audio becomes text (a Transcriber), what Send does, whether attach and camera show, and the
// words on the screen. The look is the app's too: class names (bk-composer__*) and CSS custom properties (--bk-composer-*), with defaults in styles.css.
import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { HoldToTalkBar } from './HoldToTalkBar.js';
import { Icon } from './icons.js';
import { formatDuration, type Recording } from './recorder.js';
import type { Transcriber } from './transcriber.js';
import { resolveSettings, type ComposerMode, type ComposerOpen, type ComposerSettings } from './settings.js';
import { micName, useBarHold, type HoldEnd, type HoldWords } from './useHold.js';

export type { ComposerMode, ComposerOpen };

/** A file as the app gets it in a message. A voice note recorded by a hold carries its length. */
export interface OutgoingFile {
  name: string;
  type: string;
  bytes: Uint8Array;
  durationMs?: number;
}

/** What Send hands the app: the words (trimmed; empty when only files go) and the files, in the order they were added. */
export interface ComposerMessage {
  text: string;
  files: OutgoingFile[];
}

/** Every word the composer puts on the screen; the app replaces any of them ('Hold to ask', 'Type a question'). */
export interface ComposerLabels {
  /** The bar, before a hold. */
  hold: string;
  /** The bar, after a hold that ended with a notice (the recogniser failed, nothing was heard): a hold on it is a fresh one. */
  tryAgain: string;
  /** The bar, while he holds and the mic is open. */
  release: string;
  /** The bar and the live words, while the mic opens. */
  starting: string;
  /** The bar, while his finger is off it. */
  drop: string;
  /** The live words, before any are heard. */
  listening: string;
  /** The bar, while the mic is kept on after a quick tap (talk 'tap') and the mic is open: how to stop. */
  stop: string;
  /** The bar, while he holds and the mic is open, when the words will wait in the box (send 'button'). */
  releaseToBox: string;
  /** Under the bar, before a hold. */
  hint: string;
  /** Under the bar with talk 'tap'. */
  hintTap: string;
  /** Under the bar with send 'button'. */
  hintBox: string;
  /** Under the bar with talk 'tap' and send 'button'. */
  hintTapBox: string;
  /** The quiet button below the bar that brings the text box out. */
  typeInstead: string;
  /** The text box's placeholder. */
  placeholder: string;
  /** The text box's accessible name. */
  message: string;
  send: string;
  /** The mic button beside the text box, which brings the bar out. */
  speak: string;
  attach: string;
  camera: string;
  /** Said when a hold ended without sending and its words wait in the box. */
  kept: string;
  /** The accessible name of the row of files waiting to go. */
  toSend: string;
  /** A voice note waiting to go. */
  voiceNote: string;
  /** The remove x on a file waiting to go. */
  remove: (name: string) => string;
  /** Which microphone the hold listens on: a Bluetooth input's label, or nothing for the default. */
  micName: (input: string | undefined) => string;
  /** Said when a voice note was refused and the words went without it. */
  voiceNoteRefused: (refusal: string) => string;
  /** The button on a waiting file, when the app takes taps on it (onFileTap): 'View photo.png'. */
  view: (name: string) => string;
  /** The count under the text box, when the app sets a maxLength: '12 of 1000'. */
  count: (length: number, max: number) => string;
}

export const DEFAULT_LABELS: ComposerLabels = {
  hold: 'Hold to talk',
  tryAgain: 'Try again',
  release: 'Release to send',
  starting: 'Starting the mic…',
  drop: 'Let go to keep it unsent',
  listening: 'Listening…',
  stop: 'Tap to stop',
  releaseToBox: 'Release to keep it in the box',
  hint: 'Hold the bar and speak. Slide off it to keep the words unsent.',
  hintTap: 'Hold the bar and speak, or tap it to keep the mic on and tap again to stop. Slide off it to keep the words unsent.',
  hintBox: 'Hold the bar and speak. Letting go leaves the words in the box for you to fix, then Send. Slide off it to keep the words unsent.',
  hintTapBox: 'Hold the bar and speak, or tap it to keep the mic on and tap again to stop. The words wait in the box for you to fix, then Send.',
  typeInstead: 'Type a message',
  placeholder: 'Type a message',
  message: 'Message',
  send: 'Send',
  speak: 'Speak a message',
  attach: 'Attach files',
  camera: 'Take a photo',
  kept: 'Kept what you said: tap Send.',
  toSend: 'To send',
  voiceNote: 'Voice note',
  remove: (name) => `Remove ${name}`,
  micName,
  voiceNoteRefused: (refusal) => `${refusal} The words went without the voice note.`,
  view: (name) => `View ${name}`,
  count: (length, max) => `${length} of ${max}`,
};

/** A file waiting to go, as the app is told of a tap on it (onFileTap). */
export interface WaitingFile {
  name: string;
  type: string;
  /** An object URL for the file, for a picture or a voice note; the app may show it. Not given for other files. */
  preview?: string;
  durationMs?: number;
}

/** What renderSend is given to draw the Send button with. */
export interface SendSlot {
  /** Sends what is in the box now. It ignores `sendBlocked` (the app's own button decides that) but not an empty message, a message over maxLength, or a send already under way. */
  send: () => void;
  /** There is something to send (words, a file, or canSendEmpty) and it is not over maxLength. */
  canSend: boolean;
  /** The app said sendBlocked. */
  blocked: boolean;
  /** A send is under way. */
  busy: boolean;
  /** The composer is disabled. */
  disabled: boolean;
  /** The Send label (labels.send). */
  label: string;
  /** Where it is drawn: beside the text box, or as the arrow beside the bar (files attached, nothing typed). */
  placement: 'field' | 'bar';
}

export interface ComposerProps {
  /**
   * Sends the message. Resolve (or return) false, or throw, when it did not go: the words wait in the box, nothing
   * he said is lost. A thrown Error's message is shown.
   */
  onSend: (message: ComposerMessage) => Promise<boolean | void> | boolean | void;
  /**
   * The composer's choices in one object (talk, send, type, attach, camera, voiceNote, lang); what is not given is the default
   * (DEFAULT_COMPOSER_SETTINGS) or, for attach, camera, voiceNote and lang, the older prop of that kind below.
   */
  settings?: Partial<ComposerSettings>;
  /** Fallback layout (settings has none): 'speak' (the default) is the hold bar first, 'type' the text box and Send first, with a small mic. */
  mode?: ComposerMode;
  /**
   * Which shows first, and again after a send: 'bar' (the hold bar) or 'box' (the text box; in 'speak' layout with attach and camera on its
   * left and the mic standing in for Send until there is something to send; the mic brings the bar out). Default: the bar in 'speak',
   * the box in 'type'. Changed after mount, the composer shows the new one (a share with no words opens the bar); words in the box keep the box.
   */
  open?: ComposerOpen;
  /** How audio becomes text: the browser's speech recogniser (browserSpeech) unless given, or transcribeRecording(fn). */
  transcriber?: Transcriber;
  /** Fallback for `settings.lang`: the language to listen for; the page's `<html lang>` when not given. */
  lang?: string;
  /** The app's name, in the messages that say how to allow the microphone ('this app' when not given). */
  appName?: string;
  /** Fallback for `settings.attach`: show the attach button (any file from the picker); paste and drop add files too. Hidden when not given. */
  attach?: boolean;
  /** Fallback for `settings.camera`: show the camera button (a photo, on a phone). Hidden when not given. */
  camera?: boolean;
  /** Fallback for `settings.voiceNote`: record the voice of each hold and send it with the words as a voice note. */
  recordVoice?: boolean;
  /** Words to put on the screen in place of the defaults (DEFAULT_LABELS). */
  labels?: Partial<ComposerLabels>;
  /** Says why a file cannot go (too big, say), or nothing when it can. A refused file is not added. */
  refuseFile?: (file: { name: string; type: string; size: number }) => string | undefined;
  /** Gets what the composer would say about a refused file or a failed send, in place of showing it in its own line. */
  onNotice?: (message: string) => void;
  /** A hold of the bar begins, before the microphone opens: pause what is playing aloud. Always followed by onHoldEnd (mw-06ggew.14). */
  onHoldStart?: () => void;
  /** The hold is over (`ended` says how: 'release', 'error', 'cancel', 'ended', 'hidden'): give back what onHoldStart took. */
  onHoldEnd?: (end: HoldEnd) => void;
  /** Words already in the box when it opens; the caret waits after them. */
  initialText?: string;
  /**
   * The words in the box, when the app owns them (drafts, saved prompts): the box shows exactly this, and each change (typed, a hold's
   * words kept, what a send took out) goes to onTextChange. Without it the box is the composer's own (initialText).
   */
  text?: string;
  /** Gets the box's words after each change, with `text` or without it (to save a draft as he types). */
  onTextChange?: (text: string) => void;
  /** The text box's key presses, called before the composer's own Enter handling; `event.preventDefault()` keeps Enter from sending (Tab takes a suggestion). */
  onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
  /** Drawn in the text box's wrapper (class bk-composer__field-wrap, position: relative), after the box: lay a suggestion over it. Not drawn while the bar is out. */
  fieldOverlay?: ReactNode;
  /** Send is greyed, and Enter and a spoken release do not send (the words wait in the box): the app is not ready for this message. */
  sendBlocked?: boolean;
  /** Draws the Send button in place of the composer's own (beside the text box, and the arrow beside the bar). */
  renderSend?: (slot: SendSlot) => ReactNode;
  /** A message with no words and no files may go (a quote alone); Send shows and is not greyed. */
  canSendEmpty?: boolean;
  /**
   * Files to add to the waiting row, for files that arrive after mount (a share target). Each new list (a new array) is added once,
   * through refuseFile like a picked file.
   */
  incomingFiles?: readonly File[];
  /** A tap on a waiting file (its thumbnail or name): the file and its preview URL. The file is a button only when this is given. */
  onFileTap?: (file: WaitingFile) => void;
  /** The most characters a message may have: a live 'N of M' count shows under the box and Send is greyed over it. The box does not cut. */
  maxLength?: number;
  /** The text box's rows when it is empty (one by default); it grows with the words up to its CSS max-height. */
  minRows?: number;
  autoFocus?: boolean;
  /** Nothing can be held or sent (the app is not ready). */
  disabled?: boolean;
  /** Shown at the top of the composer (a quoted message, say). */
  top?: ReactNode;
  className?: string;
}

interface Pending extends OutgoingFile {
  id: string;
  preview?: string;
}

let nextId = 1;

async function toPending(file: File | Blob, name: string, durationMs?: number): Promise<Pending> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = file.type || 'application/octet-stream';
  return {
    id: String(nextId++),
    name,
    type,
    bytes,
    ...(durationMs !== undefined && { durationMs }),
    preview: type.startsWith('image/') || type.startsWith('audio/') ? URL.createObjectURL(file) : undefined,
  };
}

const outgoing = (files: readonly Pending[]): OutgoingFile[] =>
  files.map(({ name, type, bytes, durationMs }) => ({ name, type, bytes, ...(durationMs !== undefined && { durationMs }) }));

const forget = (files: readonly Pending[]) => files.forEach((file) => file.preview && URL.revokeObjectURL(file.preview));

/**
 * The box's words once a send from it has gone: what it held when the send began is taken out and what came after stays. He changed
 * the sent words themselves: the box is left as it is, a word sent twice being better than a word lost (mw-06ggew.45).
 */
function withoutSent(box: string, held: string): string {
  return held && box.startsWith(held) ? box.slice(held.length).trimStart() : box;
}

/** Focuses the box and leaves the scroll position alone: a focus that scrolls can push a phone's page up under its status bar. */
function focusQuietly(area: HTMLTextAreaElement | null): void {
  if (!area) return;
  area.focus({ preventScroll: true });
  area.setSelectionRange(area.value.length, area.value.length);
}

export function Composer({
  onSend,
  settings: choices,
  mode: modeProp,
  open: openProp,
  transcriber,
  lang: langProp,
  appName,
  attach: attachProp,
  camera: cameraProp,
  recordVoice,
  labels: given,
  refuseFile,
  onNotice,
  onHoldStart,
  onHoldEnd,
  initialText = '',
  text: textProp,
  onTextChange,
  onKeyDown: onKeyDownProp,
  fieldOverlay,
  sendBlocked = false,
  renderSend,
  canSendEmpty = false,
  incomingFiles,
  onFileTap,
  maxLength,
  minRows = 1,
  autoFocus = false,
  disabled = false,
  top,
  className,
}: ComposerProps) {
  const labels: ComposerLabels = { ...DEFAULT_LABELS, ...given };
  const settings = resolveSettings({ settings: choices, mode: modeProp, open: openProp, attach: attachProp, camera: cameraProp, recordVoice, lang: langProp });
  const { mode, talk, send: sendBy, attach, camera, lang } = settings;
  // The bar, not the text box, is what he sees first (the app opens it so, and there is a mic at all).
  const barFirst = settings.open === 'bar' && talk !== 'off';
  // The layout as it is now, for code that runs after an await: the app may have changed `open` meanwhile (mw-06ggew.53).
  const barFirstNow = useRef(barFirst);
  barFirstNow.current = barFirst;
  const [ownText, setOwnText] = useState(initialText);
  // The app owns the box's words when it gives `text`; else they are the composer's own. Either way onTextChange hears each change.
  const text = textProp ?? ownText;
  const latest = useRef(text);
  latest.current = text;
  function setText(next: string | ((current: string) => string)) {
    const value = typeof next === 'function' ? next(latest.current) : next;
    if (value === latest.current) return;
    latest.current = value;
    if (now.current.textProp === undefined) setOwnText(value);
    now.current.onTextChange?.(value);
  }
  const [files, setFiles] = useState<Pending[]>([]);
  // What the app gives, and the files waiting, as they are now. Code that runs after an await is an older render's: he may have removed a
  // file since, and the app said sendBlocked or given another draft, so it reads these here and not its own props (mw-06ggew.60).
  const now = useRef({ files, sendBlocked, sendBy, textProp, onTextChange, onSend, onNotice, refuseFile });
  now.current = { files, sendBlocked, sendBy, textProp, onTextChange, onSend, onNotice, refuseFile };
  // The hold-to-talk bar is out in place of the text box. It takes the box's place only when the composer opens empty, when a send
  // leaves it empty, or when he asks for it (the mic): never because the words in the box were deleted (mw-06ggew.53).
  const [voice, setVoice] = useState(barFirst && !text.trim());
  // A hold ended without sending and its words wait in the box (until they are sent).
  const [kept, setKept] = useState(false);
  // What the box's words being changed, by him, the app or a hold, means for the two above. Read as a change, not as what the box
  // holds now: an app that owns the text may give back a hold's kept words later, and until then the box is still empty.
  const [shownText, setShownText] = useState(text);
  if (shownText !== text) {
    setShownText(text);
    // words came: the box stays when they are deleted
    if (text.trim()) setVoice(false);
    // the box was emptied: what was kept has gone with its words
    else if (shownText.trim()) setKept(false);
  }
  // How many times a hold has kept words: a typed send takes its note away only if none were kept while it was on its way (mw-06ggew.48).
  const keptCount = useRef(0);
  // How many sends are under way: a spoken send can begin while an earlier one is still on its way (mw-06ggew.35).
  const [sending, setSending] = useState(0);
  const busy = sending > 0;
  // The files a send has taken: on their way, or gone. A second send leaves them; one that does not go gives its files back.
  const takenBySend = useRef(new Set<string>());
  // What the composer says about a refused file or a failed send, when the app does not take it (onNotice).
  const [notice, setNotice] = useState<string | undefined>();
  // How many times something has been said: a send that goes clears only a notice said before it began (mw-06ggew.45).
  const saidCount = useRef(0);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const shutter = useRef<HTMLInputElement>(null);
  // the one hold (useBarHold), as useTalk's: whatever ends it, the words heard so far come to took()
  const hold = useBarHold({ transcriber, lang, appName, record: settings.voiceNote, onHoldStart, onHoldEnd, onWords: (words, said) => void took(words, said) });
  const holding = hold.holding;

  // Only when it opens: what he types after is his.
  useEffect(() => {
    if (autoFocus || initialText) focusQuietly(textarea.current);
  }, []);

  // The app switched between speak-first and type-first: the composer takes the new layout.
  const shownMode = useRef(barFirst);
  useEffect(() => {
    if (shownMode.current === barFirst) return;
    shownMode.current = barFirst;
    setVoice(barFirst && !latest.current.trim());
  }, [barFirst]);

  useEffect(() => {
    const area = textarea.current;
    if (!area) return;
    // grows with the words; the stylesheet's max-height caps it
    area.style.height = 'auto';
    area.style.height = `${area.scrollHeight}px`;
  }, [text, minRows]);

  // Files that arrive after mount (a share target): each new list is added once, as a picked file is.
  const taken = useRef<readonly File[] | undefined>(undefined);
  useEffect(() => {
    if (!incomingFiles || incomingFiles === taken.current) return;
    taken.current = incomingFiles;
    if (incomingFiles.length) void addFiles(incomingFiles);
  }, [incomingFiles]);

  function say(message: string) {
    saidCount.current += 1;
    const { onNotice } = now.current;
    if (onNotice) onNotice(message);
    else setNotice(message);
  }

  async function addFiles(list: FileList | readonly File[]) {
    const accepted: Pending[] = [];
    for (const file of Array.from(list)) {
      const refusal = now.current.refuseFile?.(file);
      if (refusal) {
        say(refusal);
        continue;
      }
      accepted.push(await toPending(file, file.name));
    }
    setFiles((current) => [...current, ...accepted]);
  }

  /** The voice note a hold recorded, as a file for the message. */
  function voiceFile(recording: Recording): Promise<Pending | undefined> {
    const refusal = refuseFile?.({ name: labels.voiceNote, type: recording.mime, size: recording.blob.size });
    if (refusal) {
      say(labels.voiceNoteRefused(refusal));
      return Promise.resolve(undefined);
    }
    return toPending(recording.blob, `voice-${new Date().toISOString()}.${recording.mime.split('/')[1]}`, recording.durationMs);
  }

  /** Hands the message to the app; true when it went. */
  async function deliver(words: string, attached: Pending[]): Promise<boolean> {
    setSending((count) => count + 1);
    for (const file of attached) takenBySend.current.add(file.id);
    let went = false;
    try {
      went = (await now.current.onSend({ text: words, files: outgoing(attached) })) !== false;
    } catch (err) {
      say(err instanceof Error ? err.message : String(err));
    } finally {
      if (!went) for (const file of attached) takenBySend.current.delete(file.id);
      setSending((count) => count - 1);
    }
    return went;
  }

  /**
   * It went: what went leaves, and with the box then empty the layout goes back to what it is now, the bar in 'speak' (mw-06ggew.53);
   * with words left the box stays, so a bar never takes its place while he clears them (mw-06ggew.48). A send from the box takes out of it what it held when the send began (`held`).
   * A spoken send was not from the box (no `held`): words there are a newer hold's, kept while this one was on its way (mw-06ggew.28).
   * `saidBefore` is saidCount as the send began: a notice said since then stays (mw-06ggew.45).
   */
  function sent(went: Pending[], saidBefore: number, held?: string) {
    forget(went);
    setFiles((current) => current.filter((file) => !went.includes(file)));
    if (held !== undefined) setText((current) => withoutSent(current, held));
    if (saidCount.current === saidBefore) setNotice(undefined);
    setVoice(barFirstNow.current && !latest.current.trim());
  }

  function press() {
    hold.press();
  }

  /** The words of a hold that ended without sending go in the box, unsent; the box shows in place of the bar. */
  function keep(said: string, voiceNote?: Pending) {
    if (voiceNote) setFiles((current) => [...current, voiceNote]);
    if (!said) return;
    setText((current) => (current.trim() ? `${current.trim()} ${said}` : said));
    setVoice(false);
    setKept(true);
    keptCount.current += 1;
  }

  /** What a hold handed on: words it kept (any end but a settled release) wait in the box; words heard on a release are sent. */
  async function took(words: string, released: HoldWords) {
    if (released.status === 'kept') {
      keep(words, released.recording ? await voiceFile(released.recording) : undefined);
      return;
    }
    // the send begins here: a voice note refused below is said while it is under way, and stays when the words go
    const saidBefore = saidCount.current;
    // words that could not be made out are the app's to show too, when it takes the composer's notices
    if (released.missed && onNotice) onNotice(released.missed);
    const voiceNote = released.recording ? await voiceFile(released.recording) : undefined;
    if (now.current.sendBy === 'button' || now.current.sendBlocked) {
      // send 'button': the words wait in the box, nothing selected, for him to fix a word; Send sends them
      // (and so with sendBlocked, the app not being ready for a message: nothing he said is lost)
      flushSync(() => keep(words, voiceNote));
      focusQuietly(textarea.current);
      return;
    }
    // files an earlier send still has on its way, or took while the voice note was read, are not sent again
    const waiting = now.current.files.filter((file) => !takenBySend.current.has(file.id));
    const going = voiceNote ? [...waiting, voiceNote] : waiting;
    if (await deliver(words, going)) sent(going, saidBefore);
    else {
      // it did not go: the words and the voice note wait in the box, before any a newer hold kept, nothing he said is lost. The box as it
      // is now: the composer cannot tell another draft from more typing, and writes to no draft but the one it shows (mw-06ggew.60)
      setText((current) => (current.trim() ? `${words} ${current.trim()}` : words));
      if (voiceNote) setFiles((current) => [...current, voiceNote]);
      setVoice(false);
    }
  }

  // Android Chrome raises the keyboard only for a focus inside the tap itself: draw the box now, then focus it.
  function typeInstead() {
    flushSync(() => setVoice(false));
    focusQuietly(textarea.current);
  }

  function drop() {
    hold.cancel();
  }

  /** Sends what is in the box. `force` goes past the app's sendBlocked (its own Send button, from renderSend, decides that). */
  async function send(force = false) {
    if (busy || disabled || overLimit || (sendBlocked && !force)) return;
    const words = text.trim();
    if (!words && files.length === 0 && !canSendEmpty) return;
    const saidBefore = saidCount.current;
    const keptBefore = keptCount.current;
    if (!(await deliver(words, files))) return;
    // the words a hold had kept went with the box; words kept since the send began are still there (mw-06ggew.48)
    if (keptCount.current === keptBefore) setKept(false);
    sent(files, saidBefore, text);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    onKeyDownProp?.(event);
    if (event.defaultPrevented) return;
    // Enter sends where there is a keyboard (a fine pointer), or with Ctrl or Cmd; Shift+Enter is a new line
    if (event.key === 'Enter' && !event.shiftKey && (event.metaKey || event.ctrlKey || window.matchMedia?.('(pointer: fine)').matches)) {
      event.preventDefault();
      void send();
    }
  }

  function onPaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = Array.from(event.clipboardData.files);
    if (attach && pasted.length) {
      event.preventDefault();
      void addFiles(pasted);
    }
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    if (attach && event.dataTransfer.files.length) {
      event.preventDefault();
      void addFiles(event.dataTransfer.files);
    }
  }

  function remove(file: Pending) {
    forget([file]);
    setFiles((current) => current.filter((f) => f.id !== file.id));
  }

  const overLimit = maxLength !== undefined && text.length > maxLength;
  const hasMessage = text.trim().length > 0 || files.length > 0 || canSendEmpty;
  const canSend = hasMessage && !overLimit;
  const slot = (placement: SendSlot['placement']): SendSlot => ({
    send: () => void send(true),
    canSend,
    blocked: sendBlocked,
    busy,
    disabled,
    label: labels.send,
    placement,
  });
  // The bar, when it is out (`voice`), is shown while there are no words in the box, and stays while he holds it: an older hold can put words
  // in the box meanwhile, and a bar taken from under his finger never hears him let go (mw-06ggew.28).
  const barOut = talk !== 'off' && hold.supported && (holding || (voice && text.trim().length === 0));
  // Pictures or files alone leave the mic beside Send; a voice note recorded (one per message), or words, take it away.
  const showMic = talk !== 'off' && text.trim().length === 0 && !files.some((file) => file.durationMs !== undefined);
  // 'type' always shows Send; 'speak' shows it once there is something to send, the mic standing in for it before.
  const showSend = mode === 'type' || talk === 'off' || hasMessage;

  const hint =
    talk === 'tap' ? (sendBy === 'button' ? labels.hintTapBox : labels.hintTap) : sendBy === 'button' ? labels.hintBox : labels.hint;

  const fileLook = (file: Pending) =>
    file.type.startsWith('image/') && file.preview ? (
      <img src={file.preview} alt={file.name} className="bk-composer__thumb" />
    ) : file.type.startsWith('audio/') ? (
      <span className="bk-composer__file-label bk-composer__file-label--voice">
        <Icon name="mic" size={16} />
        {labels.voiceNote} {file.durationMs !== undefined ? formatDuration(file.durationMs) : ''}
      </span>
    ) : (
      <span className="bk-composer__file-label">
        <Icon name="file" size={16} />
        <span className="bk-composer__file-name">{file.name}</span>
      </span>
    );

  const quiet = (
    <>
      {attach && (
        <button type="button" aria-label={labels.attach} className="bk-composer__button bk-composer__quiet" disabled={disabled} onClick={() => picker.current?.click()}>
          <Icon name="attach" />
        </button>
      )}
      {camera && (
        <button type="button" aria-label={labels.camera} className="bk-composer__button bk-composer__quiet bk-composer__camera" disabled={disabled} onClick={() => shutter.current?.click()}>
          <Icon name="camera" />
        </button>
      )}
    </>
  );

  return (
    <div
      className={className ? `bk-composer ${className}` : 'bk-composer'}
      data-mode={mode}
      data-layout={barOut ? 'bar' : 'field'}
      onDragOver={(event) => attach && event.preventDefault()}
      onDrop={onDrop}
      data-testid="composer"
    >
      {top}
      {files.length > 0 && (
        <div className="bk-composer__files" role="group" aria-label={labels.toSend}>
          {files.map((file) => (
            <div key={file.id} className="bk-composer__file">
              {onFileTap ? (
                <button
                  type="button"
                  aria-label={labels.view(file.name)}
                  className="bk-composer__file-open"
                  onClick={() => onFileTap({ name: file.name, type: file.type, preview: file.preview, ...(file.durationMs !== undefined && { durationMs: file.durationMs }) })}
                >
                  {fileLook(file)}
                </button>
              ) : (
                fileLook(file)
              )}
              <button type="button" aria-label={labels.remove(file.name)} className="bk-composer__remove" onClick={() => remove(file)}>
                <Icon name="x" size={11} strokeWidth={2.4} />
              </button>
            </div>
          ))}
        </div>
      )}
      {barOut ? (
        <div className="bk-composer__speak">
          <div role="status" aria-live="polite" className="bk-composer__status">
            {holding ? (
              <>
                <p data-testid="live-transcript" className="bk-composer__live">
                  {hold.mic === 'ready' ? hold.transcript || labels.listening : labels.starting}
                </p>
                {hold.mic === 'ready' && (
                  <p data-testid="mic-name" className="bk-composer__mic-name">
                    {labels.micName(hold.input)}
                  </p>
                )}
              </>
            ) : (
              <p className={hold.notice ? 'bk-composer__hint bk-composer__error' : 'bk-composer__hint'}>{hold.notice ?? hint}</p>
            )}
          </div>
          <div className="bk-composer__bar-row">
            <HoldToTalkBar
              settings={settings}
              label={holding ? (hold.mic === 'ready' ? (sendBy === 'button' ? labels.releaseToBox : labels.release) : labels.starting) : hold.notice ? labels.tryAgain : labels.hold}
              latchedLabel={hold.mic === 'ready' ? labels.stop : labels.starting}
              dropLabel={labels.drop}
              listening={holding}
              // an older hold's send does not take the bar from a newer hold (mw-06ggew.28)
              disabled={(busy && !holding) || disabled}
              onPress={press}
              onRelease={() => void hold.release()}
              onAbort={drop}
              dropOnSlideOff
            />
            {hasMessage &&
              (renderSend ? (
                renderSend(slot('bar'))
              ) : (
                <button type="button" aria-label={labels.send} className="bk-composer__button bk-composer__bar-send" disabled={busy || disabled || holding || sendBlocked || overLimit} onClick={() => void send()}>
                  <Icon name="send" />
                </button>
              ))}
          </div>
          <div className="bk-composer__quiet-row">
            {quiet}
            {settings.type && (
              <button type="button" className="bk-composer__type-instead" disabled={holding} onClick={typeInstead}>
                {labels.typeInstead}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="bk-composer__field-row">
          {mode === 'speak' && quiet}
          <div className="bk-composer__field-wrap">
            <textarea
              ref={textarea}
              value={text}
              onChange={(event) => setText(event.target.value)}
              onKeyDown={onKeyDown}
              onPaste={onPaste}
              rows={minRows}
              aria-label={labels.message}
              placeholder={labels.placeholder}
              className="bk-composer__field"
            />
            {fieldOverlay}
          </div>
          {showMic && (
            <button type="button" aria-label={labels.speak} className="bk-composer__button bk-composer__mic" disabled={!hold.supported || disabled} onClick={() => setVoice(true)}>
              <Icon name="mic" />
            </button>
          )}
          {showSend &&
            (renderSend ? (
              renderSend(slot('field'))
            ) : (
              <button type="button" aria-label={labels.send} className="bk-composer__button bk-composer__send" disabled={busy || disabled || sendBlocked || !canSend} onClick={() => void send()}>
                <Icon name="send" />
              </button>
            ))}
        </div>
      )}
      {!barOut && maxLength !== undefined && (
        <p data-testid="composer-count" className="bk-composer__count" data-over={overLimit ? 'true' : undefined}>
          {labels.count(text.length, maxLength)}
        </p>
      )}
      {!barOut && mode === 'type' && (attach || camera) && <div className="bk-composer__quiet-row">{quiet}</div>}
      {kept && text.trim().length > 0 && (
        <p role="status" className="bk-composer__kept">
          {hold.notice && <span className="bk-composer__error">{hold.notice} </span>}
          <span>{labels.kept}</span>
        </p>
      )}
      {notice && (
        <p role="alert" className="bk-composer__notice bk-composer__error">
          {notice}
        </p>
      )}
      {attach && (
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          onChange={(event) => {
            if (event.target.files) void addFiles(event.target.files);
            event.target.value = '';
          }}
        />
      )}
      {camera && (
        <input
          ref={shutter}
          type="file"
          hidden
          accept="image/*"
          capture="environment"
          onChange={(event) => {
            if (event.target.files) void addFiles(event.target.files);
            event.target.value = '';
          }}
        />
      )}
    </div>
  );
}
