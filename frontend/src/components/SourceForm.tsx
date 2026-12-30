import { useEffect, useRef, useState } from "react";
import { ACCEPTED_FILES, api } from "../api";
import { Icon } from "./Icon";

export type Mode = "file" | "text" | "audio" | "url";
export type Material =
  | { kind: "file"; blob: Blob; filename: string }
  | { kind: "url"; url: string };

export const MODE_INFO: Record<Mode, { emoji: string; title: string; short: string; hint: string }> = {
  file: { emoji: "📄", title: "Upload files", short: "Files", hint: "PDF, Word, slides, images or audio" },
  text: { emoji: "🗒️", title: "Paste text", short: "Text", hint: "Drop in notes or an article" },
  audio: { emoji: "🎙️", title: "Capture audio", short: "Audio", hint: "Record live or upload a recording" },
  url: { emoji: "🔗", title: "Link a web page", short: "Link", hint: "Any public article or docs page" },
};

const MAX_MB = 25; // mirrors max_upload_mb on the server

/** Upload every piece of material to a workspace, one after another. */
export async function uploadMaterial(token: string, items: Material[], onEach?: (done: number) => void) {
  let done = 0;
  for (const m of items) {
    if (m.kind === "url") await api.addUrl(token, m.url);
    else await api.uploadSource(token, m.blob, m.filename);
    onEach?.(++done);
  }
}

const slug = (s: string) => s.trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "notes";

/**
 * Collects material for one mode and reports it upward as ready-to-upload items.
 * `suggestedName` is a good default title for the set.
 */
export default function SourceForm({
  mode,
  multiple = true,
  onChange,
}: {
  mode: Mode;
  multiple?: boolean;
  onChange: (items: Material[], suggestedName: string) => void;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [rec, setRec] = useState<{ blob: Blob; filename: string } | null>(null);
  const [error, setError] = useState("");
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (mode === "file") {
      onChange(files.map((f) => ({ kind: "file", blob: f, filename: f.name })), files[0]?.name.replace(/\.[^.]+$/, "") ?? "");
    } else if (mode === "text") {
      const first = text.trim().split("\n")[0]?.slice(0, 60) ?? "";
      onChange(text.trim() ? [{ kind: "file", blob: new Blob([text], { type: "text/plain" }), filename: `${slug(first)}.txt` }] : [], first || "Pasted notes");
    } else if (mode === "audio") {
      onChange(files.length ? files.map((f) => ({ kind: "file", blob: f, filename: f.name })) : rec ? [{ kind: "file", blob: rec.blob, filename: rec.filename }] : [], files[0]?.name.replace(/\.[^.]+$/, "") ?? "Lecture recording");
    } else {
      let host = "";
      let valid = false;
      try {
        const u = new URL(url.trim());
        valid = u.protocol === "http:" || u.protocol === "https:";
        host = u.hostname.replace(/^www\./, "");
      } catch { /* not a URL yet */ }
      onChange(valid ? [{ kind: "url", url: url.trim() }] : [], host);
    }
  }, [mode, files, text, url, rec]); // eslint-disable-line react-hooks/exhaustive-deps

  const accept = (list: FileList | File[]) => {
    const picked = Array.from(list);
    const ok: File[] = [];
    for (const f of picked) {
      const ext = "." + (f.name.split(".").pop() ?? "").toLowerCase();
      if (!ACCEPTED_FILES.includes(ext)) { setError(`“${f.name}” isn't a supported type.`); continue; }
      if (f.size > MAX_MB * 1024 * 1024) { setError(`“${f.name}” is over ${MAX_MB} MB.`); continue; }
      if (f.size === 0) { setError(`“${f.name}” is empty.`); continue; }
      ok.push(f);
    }
    if (ok.length) setError("");
    setFiles((cur) => (multiple ? [...cur, ...ok] : ok.slice(0, 1)));
    setRec(null);
  };

  const filePicker = (label: string, hint: string, emoji: string, accepts: string) => (
    <>
      <label
        className={`drop ${over ? "over" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); accept(e.dataTransfer.files); }}
      >
        <span className="em">{emoji}</span>
        <b>{label}</b>
        <div>{hint}</div>
        <input ref={inputRef} className="sr-only" type="file" multiple={multiple} accept={accepts} onChange={(e) => { if (e.target.files) accept(e.target.files); e.target.value = ""; }} />
      </label>
      {files.length > 0 && (
        <div className="files">
          {files.map((f, i) => (
            <div className="file-row" key={f.name + i}>
              <span>{f.name}</span>
              <small>{(f.size / 1024 / 1024).toFixed(1)} MB</small>
              <button type="button" className="icon-btn" style={{ width: 32, height: 32, border: 0 }} aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><Icon name="x" size={16} /></button>
            </div>
          ))}
        </div>
      )}
    </>
  );

  return (
    <div>
      {mode === "file" && filePicker("Drop files here or click to browse", `PDF, Word, PowerPoint, text, images or audio · up to ${MAX_MB} MB each`, "📄", ACCEPTED_FILES.join(","))}

      {mode === "text" && (
        <>
          <textarea className="field textarea" style={{ padding: 16, height: 280 }} placeholder="Paste your notes, an article or a chapter here…" value={text} onChange={(e) => setText(e.target.value)} aria-label="Text to learn from" />
          <p className="note">{text.trim().length.toLocaleString()} characters</p>
        </>
      )}

      {mode === "url" && (
        <>
          <input className="field plain" type="url" inputMode="url" placeholder="https://en.wikipedia.org/wiki/…" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Web address" autoFocus />
          <p className="note">Paperloom reads the page's text. Pages behind a login, and YouTube links, may not work.</p>
        </>
      )}

      {mode === "audio" && (
        <>
          <Recorder disabled={files.length > 0} onDone={(blob, filename) => { setRec({ blob, filename }); setFiles([]); }} onClear={() => setRec(null)} has={!!rec} />
          <p className="note" style={{ textAlign: "center", margin: "6px 0 14px" }}>or</p>
          {filePicker("Upload an audio file", `MP3, WAV, M4A, OGG, FLAC, AAC or WebM · up to ${MAX_MB} MB`, "🎧", ".wav,.mp3,.flac,.m4a,.ogg,.webm,.aac")}
        </>
      )}

      {error && <div className="err" role="alert">{error}</div>}
    </div>
  );
}

function Recorder({ onDone, onClear, has, disabled }: { onDone: (b: Blob, name: string) => void; onClear: () => void; has: boolean; disabled: boolean }) {
  const [on, setOn] = useState(false);
  const [secs, setSecs] = useState(0);
  const [err, setErr] = useState("");
  const mr = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number>(0);

  useEffect(() => () => { window.clearInterval(timer.current); mr.current?.stream.getTracks().forEach((t) => t.stop()); }, []);

  const start = async () => {
    setErr("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunks.current = [];
      rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType || "audio/webm";
        const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
        onDone(new Blob(chunks.current, { type }), `lecture-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.${ext}`);
      };
      rec.start();
      mr.current = rec;
      setSecs(0);
      setOn(true);
      timer.current = window.setInterval(() => setSecs((s) => s + 1), 1000);
    } catch {
      setErr("Couldn't use the microphone. Allow access in your browser, or upload a file instead.");
    }
  };
  const stop = () => {
    window.clearInterval(timer.current);
    mr.current?.stop();
    setOn(false);
  };
  const mmss = `${String(Math.floor(secs / 60)).padStart(2, "0")}:${String(secs % 60).padStart(2, "0")}`;
  return (
    <div className="rec" style={{ opacity: disabled ? 0.4 : 1, pointerEvents: disabled ? "none" : "auto" }}>
      <button type="button" className={`rec-btn ${on ? "on" : ""}`} onClick={on ? stop : start} aria-label={on ? "Stop recording" : "Start recording"}>
        <Icon name={on ? "stop" : "mic"} size={34} />
      </button>
      <time>{mmss}</time>
      {has && !on && <span className="chip lime">Recording saved · <button type="button" style={{ background: "none", border: 0, color: "inherit", textDecoration: "underline" }} onClick={() => { setSecs(0); onClear(); }}>discard</button></span>}
      {err && <div className="err" role="alert">{err}</div>}
    </div>
  );
}
