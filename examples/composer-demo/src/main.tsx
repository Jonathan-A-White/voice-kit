// The composer demo: the composer at the foot of a phone-sized page, attach and camera on. Attach a picture and a Send
// arrow stands beside Hold to talk; one tap sends the picture with no words, and what the app got is written above.
// Above it, a form with its own text box and text area, each with a MicField beside it: hold the mic and the words are
// added after what the box already holds (MicField never saves; the form's Save does).
import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { Composer, MicField, type ComposerMessage } from 'voice-kit/composer';
import 'voice-kit/composer/styles.css';

function describe(message: ComposerMessage): string {
  const files = message.files.map((file) => `${file.name} (${file.bytes.length} bytes)`).join(', ') || 'no files';
  return `Sent: ${message.text ? `"${message.text}"` : 'no words'}, ${files}`;
}

/** A form of the app's own: a title (an input) and a note (a textarea), each with its own mic, and the form's own Save. */
function NoteForm({ onSave }: { onSave: (title: string, note: string) => void }) {
  const [title, setTitle] = useState('Trip to the lake');
  const [note, setNote] = useState('Packed the tent and the stove.');
  const [notice, setNotice] = useState<string | undefined>();
  const row = { display: 'flex', alignItems: 'flex-end', gap: '0.5rem', marginBottom: '0.75rem' } as const;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSave(title, note);
      }}
    >
      <div style={row}>
        <label style={{ flex: 1 }}>
          Title
          <input name="title" value={title} onChange={(e) => setTitle(e.target.value)} style={{ display: 'block', width: '100%', boxSizing: 'border-box' }} />
        </label>
        <MicField value={title} onChange={setTitle} label="Say the title" onNotice={setNotice} appName="the demo" />
      </div>
      <div style={row}>
        <label style={{ flex: 1 }}>
          Note
          <textarea name="note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} style={{ display: 'block', width: '100%', boxSizing: 'border-box' }} />
        </label>
        <MicField value={note} onChange={setNote} label="Say the note" onNotice={setNotice} appName="the demo" />
      </div>
      {notice && <p role="status">{notice}</p>}
      <button type="submit">Save</button>
    </form>
  );
}

function App() {
  const [log, setLog] = useState<string[]>([]);
  return (
    <>
      <main style={{ flex: 1, overflow: 'auto', padding: '1rem' }}>
        <h1 style={{ fontSize: '1.25rem' }}>voice-kit composer demo</h1>
        <p>Attach a picture (the paperclip or the camera) and a Send arrow appears beside Hold to talk.</p>
        <p>Or hold a round mic beside a box below and talk: the words are added after what the box holds.</p>
        <NoteForm onSave={(title, note) => setLog((lines) => [...lines, `Saved: "${title}", "${note}"`])} />
        <ul data-testid="log">
          {log.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </main>
      <Composer
        attach
        camera
        onSend={(message) => {
          setLog((lines) => [...lines, describe(message)]);
        }}
      />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
