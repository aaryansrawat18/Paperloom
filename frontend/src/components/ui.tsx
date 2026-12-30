import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

// ---- set colours: a stable gradient and initials derived from the name ------

const PALETTES: [string, string, string][] = [
  ["#9be12b", "#16352c", "#6aa012"],
  ["#ff9a5c", "#5a1f3f", "#ffd0b0"],
  ["#5cc8ff", "#1c2a66", "#b9ecff"],
  ["#c18bff", "#2a1b5c", "#e8d3ff"],
  ["#ffd45c", "#5a3c14", "#fff0b8"],
  ["#5cffb5", "#123b4a", "#c2ffe5"],
];
function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}
export const paletteFor = (key: string) => PALETTES[hash(key) % PALETTES.length];
export function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
  if (!words.length) return "P";
  return (words.length === 1 ? words[0].slice(0, 2) : words[0][0] + words[1][0]).toUpperCase();
}

export function Tile({ id, name, size }: { id: string; name: string; size?: "sm" }) {
  const [a, b, ink] = paletteFor(id);
  return (
    <div className={`tile ${size ?? ""}`} style={{ background: `linear-gradient(135deg, ${a}, ${b})`, color: ink }} aria-hidden="true">
      {initials(name)}
    </div>
  );
}

export function Swatch({ id }: { id: string }) {
  return <span className="swatch" style={{ background: paletteFor(id)[0] }} />;
}

export function Logo() {
  return <span className="logo">Paper<b>l</b>oom</span>;
}

// ---- the mascot -------------------------------------------------------------
export function Gecko({ className = "gecko", mood = "happy" }: { className?: string; mood?: "happy" | "sad" | "wow" }) {
  return (
    <svg className={className} viewBox="0 0 80 80" role="img" aria-label="Paperloom">
      <path d="M40 8c-3-4-1-6 1-4 1-3 4-2 3 1 12 3 21 13 21 27 0 8-4 15-9 19l6 11-13-5c-3 1-6 1-9 1-15 0-26-10-26-23C14 21 25 9 40 8z" fill="#9be12b" />
      <path d="M48 10c4 2 7 5 9 9-3 0-6-1-9-3z" fill="#7fc21c" />
      <ellipse cx="29" cy="38" rx="9" ry="10" fill="#1b1f3a" />
      <ellipse cx="51" cy="38" rx="9" ry="10" fill="#1b1f3a" />
      <circle cx={mood === "wow" ? 29 : 31} cy="35" r="3.4" fill="#fff" />
      <circle cx={mood === "wow" ? 51 : 53} cy="35" r="3.4" fill="#fff" />
      {mood === "sad" ? (
        <path d="M33 57c4-3 10-3 14 0" stroke="#1b1f3a" strokeWidth="3" fill="none" strokeLinecap="round" />
      ) : (
        <path d="M33 54c4 4 10 4 14 0" stroke="#1b1f3a" strokeWidth="3" fill="none" strokeLinecap="round" />
      )}
    </svg>
  );
}

// ---- toast ------------------------------------------------------------------
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number>(0);
  const show = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && <div className="toast" role="status">{msg}</div>}
    </ToastCtx.Provider>
  );
}

// ---- menu (the "..." button) ------------------------------------------------
export function Menu({ children, label = "More options" }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  return (
    <div className="menu-wrap" ref={ref}>
      <button className="icon-btn" style={{ border: 0 }} aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(!open); }}>
        <Icon name="more" />
      </button>
      {open && <div className="menu" role="menu" onClick={() => setOpen(false)}>{children}</div>}
    </div>
  );
}

// ---- modal ------------------------------------------------------------------
export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Ring({ pct, size = 120 }: { pct: number; size?: number }) {
  const r = (size - 16) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="12" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--lime)" strokeWidth="12" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
      </svg>
      <span>{Math.round(pct)}%</span>
    </div>
  );
}

export const sourceEmoji = (t: string) =>
  ({ pdf: "📄", docx: "📝", pptx: "📊", text: "🗒️", image: "🖼️", audio: "🎙️", web: "🔗" } as Record<string, string>)[t] ?? "📎";

export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}
