# Changelog: voice-kit

Newest first. Breaking changes come first in a release, each with its migration in one sentence.

Each library keeps its own changelog; this one records the repo's releases and points at them:

- [@voice-kit/composer](packages/composer/CHANGELOG.md)
- [@voice-kit/speech](packages/speech/CHANGELOG.md)
- [@voice-kit/talks](packages/talks/CHANGELOG.md)
- [@voice-kit/testing](packages/testing/CHANGELOG.md)
- [@voice-kit/wake](packages/wake/CHANGELOG.md)
- [@voice-kit/handsfree](packages/handsfree/CHANGELOG.md)

## v0.21.8 (2026-12-24)

- @voice-kit/composer 0.9.8 (mw-06ggew.71): `MicField` no longer writes one draft's text into another when the app changes `value` and
  `onChange` during a hold. See [its changelog](packages/composer/CHANGELOG.md).

## v0.21.7 (2026-12-23)

- @voice-kit/composer 0.9.7 (mw-06ggew.60): a spoken send goes by the files, `sendBlocked` and callbacks as they are when the voice note
  has been read, and a send that waits never writes one draft's text into another. See [its changelog](packages/composer/CHANGELOG.md).

## v0.21.6 (2026-12-23)

- @voice-kit/composer 0.9.6 (mw-06ggew.53): the kept note no longer comes back over typed words, a send that ends after the app changed
  `open` keeps the new layout, and the bar no longer takes the box's place while he clears it. See [its changelog](packages/composer/CHANGELOG.md).

## v0.21.5 (2026-12-23)

- @voice-kit/composer 0.9.5 (mw-06ggew.48): after a typed send that leaves words in the box, the kept note no longer stands over typed
  words, and the bar no longer takes the box's place while he clears it. See [its changelog](packages/composer/CHANGELOG.md).

## v0.21.4 (2026-12-23)

- @voice-kit/composer 0.9.4 (mw-06ggew.45): words typed while a message is being sent are no longer wiped when it goes, and a later send
  no longer clears the notice of an earlier one that did not go. See [its changelog](packages/composer/CHANGELOG.md).

## v0.21.3 (2026-12-23)

- @voice-kit/composer 0.9.3 (mw-06ggew.35): an older hold that finishes late no longer swaps two holds' words in `MicField`, and two
  spoken sends under way no longer send a waiting file twice. See [its changelog](packages/composer/CHANGELOG.md).

## v0.21.2 (2026-12-23)

- @voice-kit/composer 0.9.2 (mw-06ggew.28): pressing the mic again before the last hold has settled no longer loses the first hold's words
  or gives the second's twice. See [its changelog](packages/composer/CHANGELOG.md).

## v0.21.1 (2026-12-23)

- @voice-kit/composer 0.9.1 (mw-06ggew.27): the microphone no longer stays open after he lets go of a press made just as the bar is drawn
  or as the last hold ends. See [its changelog](packages/composer/CHANGELOG.md).

## v0.21.0 (2026-11-14)

- @voice-kit/handsfree 0.2.0 (mw-rl10piw.3): a spoken-command router (`normaliseSpoken`, `defineSpoken`, `route`: words to a named
  command the app maps to its own), `watchThreeFingerTaps` (the three-finger tap), and the React entry `voice-kit/handsfree/react`
  (`useHandsFree`, `useThreeFingerTap`, `HandsFreeMark`, the microphone mark) with `voice-kit/handsfree/styles.css`. See
  [its changelog](packages/handsfree/CHANGELOG.md).
- @voice-kit/testing 0.6.0: `threeFingerTap(target)` in `voice-kit/testing/handsfree`. See [its changelog](packages/testing/CHANGELOG.md).

## v0.20.0 (2026-11-14)

- New library @voice-kit/handsfree 0.1.0 (mw-rl10piw.2): the hands-free session as `voice-kit/handsfree`. On the wake word a short
  soft chime, then it listens until a silence of a set length (1.5 s, a setting) and hands the words to the app; a follow-up window
  (8 s) with no wake word when the app asks; a lower chime when it closes with nothing heard; `onOpen` and `onClose` hooks, paired
  once in every path, so the app pauses and resumes its sound; a wake over a command calls `onInterrupt`. Two microphone ways,
  'handover' (the default) and 'share'. No React; it imports `voice-kit/wake` and only types from `voice-kit/composer`. See
  [its changelog](packages/handsfree/CHANGELOG.md).
- @voice-kit/testing 0.5.0: `voice-kit/testing/handsfree`, a fake wake word (`installWake`, `wakeInitScript`; `say()`, `listening`,
  `starts`, `failWith(kind)`). @voice-kit/wake's `startWake` has the one testing seam it needs: when the fake is installed on
  `globalThis.__bsvKitTesting.wake`, `startWake` hands the call to it and opens no microphone. See
  [its changelog](packages/testing/CHANGELOG.md).

## v0.19.0 (2026-11-14)

- New library @voice-kit/wake 0.1.0 (mw-rl10piw.1): the wake word 'Hey Lampas' as `voice-kit/wake`. The detector, the microphone tap
  (an AudioWorklet) and the Web Worker are lifted from examples/wake-spike, which now runs on the package, and the trained model is
  packed at `voice-kit/wake/models/hey-lampas.json` with its `licences.json`. `startWake(options)` opens the microphone, loads the
  model and calls `onWake`; every failure is a value with a kind. No bundler is needed (the worklet and the worker start from `blob:`
  URLs). The model, the detector and the numbers are the spike's, unchanged. See [its changelog](packages/wake/CHANGELOG.md).

## v0.18.4 (2026-10-23)

- @voice-kit/forms 0.1.2 (mw-m45m0h.1): the grind fragment `helping-with-a-form.md` now says the tutor asks only about empty required
  fields, the first of them in screen order even when an optional field comes before it on the screen, and never about an optional
  field (it may name the empty optional ones in the sentence that says the form is ready). Text only. See
  [its changelog](packages/forms/CHANGELOG.md).

## v0.18.3 (2026-10-23)

- @voice-kit/composer 0.8.1 (mw-k4sekr.2): the recorder's duration, `useTalk`'s tap-or-hold and the listen's live stretch are measured on
  `performance.now`, so a step back of the wall clock never shows a negative length, latches a long hold, or skips the idle reset. See
  [its changelog](packages/composer/CHANGELOG.md).

## v0.18.2 (2026-10-23)

- @voice-kit/testing 0.4.1 (mw-k4sekr.1): the fake speech's default clock is `performance.now`, as the fake mic's is, so a step back of the
  wall clock mid-utterance no longer makes it run on past its end. See [its changelog](packages/testing/CHANGELOG.md).

## v0.18.1 (2026-10-23)

- @voice-kit/forms 0.1.1 (mw-63u3pr.1): the grind fragment `helping-with-a-form.md` gives one rule for optional fields: once every
  required field holds something the tutor says the form is ready and leaves `form_ask` out (it may name the empty optional fields in
  that sentence), instead of also being told to go on to optional ones. Text only. See [its changelog](packages/forms/CHANGELOG.md).

## v0.18.0 (2026-10-23)

- @voice-kit/talks 0.10.0 (mw-o480n1.5): the app's own look in `TalkList`: `renderRow(row, open)`, `filter(row)`, `search` (the `searchTalks`
  options), `renderNote(kind, text)` and `classNames`; each row carries its `summary` and, when searching, its `hit`; the store is a
  `TalkReader`. The search field now sits in a `<div class="bk-talklist__searchwrap">`; otherwise the default list draws as before.
  Additive. See [its changelog](packages/talks/CHANGELOG.md).

## v0.17.0 (2026-10-23)

- @voice-kit/talks 0.9.0 (mw-o480n1.4): a pluggable search: `searchTalks` takes `places(talk)` (what is searched: the title and each
  turn unless given), `fold(text)` (`foldText`, case and accents, unless given) and `snippet(text, at, term)` (`defaultSnippet`, the
  kit's 30-before/60-after line, unless given); `maxMatches` may be `Infinity`. With none given the results are as before. Additive.
  See [its changelog](packages/talks/CHANGELOG.md).

## v0.16.0 (2026-10-23)

- @voice-kit/talks 0.8.0 and @voice-kit/testing 0.4.0 (mw-o480n1.3): app fields on a turn: `Turn<F>.fields?` and `TalkSummary<F>.fields?`,
  kept by copy by the in-memory store, the Dexie store (still schema version 2) and the fake of `@voice-kit/testing`; `TalkReader<F>`
  (`list` and `get` only) is what `TalkList` and `searchTalks` read through. The type argument defaults, so an app that gives no fields
  is unchanged. Additive. See [talks](packages/talks/CHANGELOG.md) and [testing](packages/testing/CHANGELOG.md).

## v0.15.0 (2026-10-23)

- @voice-kit/talks 0.7.0 (mw-o480n1.2): notes an app keeps by name: `applyNoteUpdates` over an app's `NoteStore` (`nameOf`, `append`,
  `replace`, `remove`) applies a grind's `memory_update` list, an append always and a replace or remove only when `directed`; a name
  outside the app's scheme or a write that fails is refused as a line, never thrown. Also `isNoteUpdate` and `readNoteUpdates`. The
  per-talk memory is unchanged. Additive. See [its changelog](packages/talks/CHANGELOG.md).

## v0.14.0 (2026-10-23)

- @voice-kit/talks 0.6.0 (mw-o480n1.1): an app's own cutting steps in `fitHistory`: `fitRequest(request, steps, { maxBytes, extraBytes?,
  sizeOf? })` runs an ordered list of cuts, each repeated while the request is over budget until it has nothing left to cut; the kit's
  `fitHistory` is two such steps and behaves as before. Also `clipLongAnswers`, `dropOldestTurn`, `clipText`, `jsonBytes`,
  `CLIPPED_CHARS` and `CLIP_MARK`. Additive. See [its changelog](packages/talks/CHANGELOG.md).

## v0.13.0 (2026-10-23)

- @voice-kit/composer 0.8.0 (mw-fu7dqf.3): `strictLang`, a hold that hears one language or nothing (never en-US, never the browser's
  default), ending with a `'language-not-supported'` error that names the language; `failure` on the hold's state. Additive. See
  [its changelog](packages/composer/CHANGELOG.md).

## v0.12.0 (2026-10-23)

- @voice-kit/talks 0.5.0 (mw-t3xu9a.3): the grind side of the tutor client, `voice-kit/talks/grind`: the instructions part that teaches
  the protocol (under 6,000 bytes), the answer schema fragment for `asks`, `do`, `go`, `misses` and `said`, and an example answer of
  each kind; the plain files ship too. Additive. See [its changelog](packages/talks/CHANGELOG.md).

## v0.11.0 (2026-10-23)

- @voice-kit/talks 0.4.0 (mw-t3xu9a.2): the tutor client learns what to carry up front, by counting. A screen's up-front list is the
  core facts plus those asked back at least 2 times in its last 50 turns (settable), `applyWeights` records an applied list with its
  date and source, `rate` / `change` give ask-backs per 100 turns before and after, and `weightsReport(since)` is what a nightly
  run reads (with `changed`). The tutor record gains `turn` and `weights` lines. See [its changelog](packages/talks/CHANGELOG.md).
- @voice-kit/testing 0.3.1 (mw-t3xu9a.2): the fake talk store keeps the new record lines. Additive.

## v0.10.0 (2026-10-23)

- @voice-kit/talks 0.3.0 (mw-t3xu9a.1): the tutor client. `defineRegistry({ facts, commands, places })` and
  `createTutorClient(...)`: each request carries the up-front facts and the catalogue under a byte budget; an answer's `asks` get a
  follow-up round (two at most), its `do` runs commands (free, undoable, confirm), its `go` opens a place, and every ask-back and
  miss is recorded per screen. The in-memory and Dexie stores keep the record and the up-front lists (`TutorStore`; the Dexie
  database goes to version 2). The core still imports nothing. See [its changelog](packages/talks/CHANGELOG.md).
- @voice-kit/testing 0.3.0 (mw-t3xu9a.1): the fake talk store is also a `TutorStore`. Additive.

## v0.9.0 (2026-10-22)

- @voice-kit/talks 0.2.0 (mw-79en7t.31): talks kept on the device and shown on screen. `voice-kit/talks/dexie` (`createDexieStore`, a
  `TalkStore` in IndexedDB through Dexie, held to the same contract as the in-memory store), `voice-kit/talks/react` (`TalkList`, a
  searchable list that opens a talk) and `voice-kit/talks/styles.css`. The core `voice-kit/talks` still imports nothing. `dexie` is
  a new optional peer. See [its changelog](packages/talks/CHANGELOG.md).
- @voice-kit/testing 0.2.0 (mw-79en7t.31): `voice-kit/testing/talks` (also exported from the package index): `createFakeGrind`, a grind
  that answers scripted turns, and `createFakeTalkStore`, an in-memory store that records every call. Additive. See
  [its changelog](packages/testing/CHANGELOG.md).
- The consumer smoke covers the new entry points (the exports map now has twelve).

## v0.8.0 (2026-10-21)

- @voice-kit/speech 0.2.0 (mw-vmx5cb.4): `speak()` takes `voice`, `rate`, `pitch` and `rank`, and `preferredVoice()` takes a `rank`
  function applied after the language match. Additive: left out, behaviour is today's. See [its changelog](packages/speech/CHANGELOG.md).

## v0.7.0 (2026-10-21)

- @voice-kit/composer 0.7.0 (mw-06ggew.14): one hold for the Composer and `useTalk` (`useBarHold`); every way a hold ends hands on
  the words heard so far, through both; `onHoldStart` and `onHoldEnd` on the Composer too. Breaking for an `onWords` that sends
  whatever it gets: see [its changelog](packages/composer/CHANGELOG.md).

## 0.1.0 (2026-10-16, not yet tagged)

- New: the repo. `@voice-kit/composer`, `@voice-kit/speech` and `@voice-kit/testing` moved from bsv-kit at
  b8b2ba303b9397ddb83935f9bde74107903bb074, where they were @bsv-kit/composer 0.3.0, @bsv-kit/speech 0.1.0 and
  @bsv-kit/testing 0.1.0, with the composer demo and bsv-kit's tooling (lint, typecheck, the personal and credits
  checks, the consumer smoke test, the Chromium tests, CI). The code is unchanged.
- Changed (breaking, for an app moving from bsv-kit): the entry points are `voice-kit/composer`,
  `voice-kit/composer/styles.css`, `voice-kit/speech`, `voice-kit/speech/react`, `voice-kit/speech/styles.css`,
  `voice-kit/testing/speech` and `voice-kit/testing/mic`. Migration: install voice-kit by commit and change `bsv-kit/` to
  `voice-kit/` in each of those imports; the `bk-` class names, the `--bk-*` properties and `window.__bsvKitTesting` are
  unchanged.
- Package versions: composer 0.3.0, speech 0.1.0, testing 0.1.0.
