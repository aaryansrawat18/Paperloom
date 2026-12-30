import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { api, type ChatMessage, type SourceReference } from "../api";
import { useSetData } from "../data";
import { useSet } from "../store";
import { Icon } from "../components/Icon";
import { Gecko } from "../components/ui";

interface Msg { id: string; role: "user" | "assistant"; content: string; sources: SourceReference[]; failed?: boolean }

// A deliberately tiny renderer: **bold**, `code` and "- " bullets. Anything else stays text.
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? <strong key={i}>{part.slice(2, -2)}</strong>
    : part.startsWith("`") && part.endsWith("`") && part.length > 2 ? <code key={i}>{part.slice(1, -1)}</code>
    : <Fragment key={i}>{part}</Fragment>);
}
function Rich({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => { if (bullets.length) blocks.push(<ul key={`u${blocks.length}`}>{bullets.map((b, i) => <li key={i}>{inline(b)}</li>)}</ul>); bullets = []; };
  text.split("\n").forEach((line, i) => {
    const m = line.match(/^\s*[-*•]\s+(.*)/);
    if (m) bullets.push(m[1]);
    else { flush(); if (line.trim()) blocks.push(<p key={i} style={{ margin: "0 0 8px" }}>{inline(line)}</p>); }
  });
  flush();
  return <>{blocks}</>;
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export default function ChatPage() {
  const { id } = useParams();
  const set = useSet(id);
  const nav = useNavigate();
  const { data } = useSetData(set);
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!set) return;
    api.history(set.token)
      .then((h) => setMsgs(h.messages.map((m: ChatMessage) => ({ id: m.id, role: m.role, content: m.content, sources: m.sources ?? [] }))))
      .catch((e) => { setError((e as Error).message); setMsgs([]); });
  }, [set?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs, busy]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && nav(`/set/${id}`);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [nav, id]);

  if (!set) return <Navigate to="/library" replace />;

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    setQ("");
    setError("");
    setBusy(true);
    setMsgs((m) => [...(m ?? []), { id: crypto.randomUUID(), role: "user", content: question, sources: [] }]);
    try {
      const r = await api.ask(set.token, question);
      setMsgs((m) => [...(m ?? []), { id: crypto.randomUUID(), role: "assistant", content: r.answer, sources: r.sources }]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fullscreen" role="dialog" aria-label="Chat">
      <div className="fs-head">
        <h1>Ask Paperloom · {data?.title ?? set.name}</h1>
        <button className="icon-btn" aria-label="Close chat" onClick={() => nav(`/set/${set.id}`)}><Icon name="x" /></button>
      </div>
      <div className="chat-body">
        <div className="chat-inner">
          {msgs === null && <div className="skeleton" style={{ height: 80 }} />}
          {msgs?.length === 0 && (
            <div style={{ textAlign: "center", padding: "30px 0" }}>
              <Gecko className="gecko" />
              <h2 style={{ fontSize: 30, margin: "12px 0 6px" }}>What are you stuck on?</h2>
              <p className="note" style={{ marginBottom: 20 }}>I only answer from the material in this set, and I show you where each answer came from.</p>
              <div className="suggest">
                {(data?.suggested.length ? data.suggested : ["Summarise the main ideas.", "What should I remember most?"]).map((s) => (
                  <button key={s} onClick={() => send(s)}>{s}</button>
                ))}
              </div>
            </div>
          )}
          {msgs?.map((m) => <Bubble key={m.id} m={m} />)}
          {busy && <div className="msg bot"><div className="bubble"><span className="typing" aria-label="Paperloom is thinking"><i /><i /><i /></span></div></div>}
          {error && <div className="err" role="alert">{error}</div>}
          <div ref={end} />
        </div>
      </div>
      <div className="chat-input">
        <form onSubmit={(e) => { e.preventDefault(); send(q); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={2000} placeholder="Ask about your material…" aria-label="Your question" autoFocus />
          <button className="btn primary" disabled={busy || !q.trim()} aria-label="Send"><Icon name="send" size={20} /></button>
        </form>
      </div>
    </div>
  );
}

function Bubble({ m }: { m: Msg }) {
  const [open, setOpen] = useState<number | null>(null);
  if (m.role === "user") return <div className="msg user"><div className="bubble">{m.content}</div></div>;
  return (
    <div className="msg bot">
      <div className="bubble">
        <Rich text={m.content} />
        {m.sources.length > 0 && (
          <>
            <div className="cites" aria-label="Sources">
              {m.sources.map((s, i) => (
                <button key={s.chunk_id + i} className={`cite ${open === i ? "on" : ""}`} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                  📎 {s.filename}{s.start_time != null ? ` · ${mmss(s.start_time)}` : ""}
                </button>
              ))}
            </div>
            {open !== null && <div className="cite-text">{m.sources[open].text}</div>}
          </>
        )}
      </div>
    </div>
  );
}
