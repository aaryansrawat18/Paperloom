import { useCallback, useEffect, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { useSetData } from "../data";
import { useSet } from "../store";
import { Icon } from "../components/Icon";

const MIN = 0.1;
const MAX = 3;

function clean(code: string) {
  return code.replace(/^\s*```(?:mermaid)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
}

export default function MindMapPage() {
  const { id } = useParams();
  const set = useSet(id);
  const nav = useNavigate();
  const { data, error } = useSetData(set);
  const [svg, setSvg] = useState("");
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [renderError, setRenderError] = useState("");
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const [drag, setDrag] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const last = useRef({ x: 0, y: 0 });
  const code = data?.mindMap?.content.mermaid;

  // Mermaid is big, so it loads only when a mind map is opened.
  useEffect(() => {
    if (!code) return;
    let live = true;
    const rid = `mm${Date.now()}`;
    (async () => {
      try {
        const { default: mermaid } = await import("mermaid");
        mermaid.initialize({
          startOnLoad: false,
          theme: "dark",
          securityLevel: "strict",
          flowchart: { useMaxWidth: false, curve: "basis" },
          fontFamily: "Outfit Variable, system-ui, sans-serif",
        });
        const out = await mermaid.render(rid, clean(code));
        if (!live) return;
        const vb = out.svg.match(/viewBox="([\d.\s-]+)"/)?.[1].split(/\s+/).map(Number);
        const w = vb?.[2] ?? 1200;
        const h = vb?.[3] ?? 800;
        // Pin the SVG to its natural pixel size; the wrapper scales it.
        setSvg(out.svg.replace(/<svg([^>]*?)>/, (_m, attrs: string) => `<svg${attrs.replace(/\s(width|height)="[^"]*"/g, "").replace(/style="[^"]*"/, "")} width="${w}" height="${h}">`));
        setSize({ w, h });
        setRenderError("");
      } catch (e) {
        document.getElementById(`d${rid}`)?.remove();
        if (live) setRenderError((e as Error).message || "The diagram couldn't be drawn.");
      }
    })();
    return () => { live = false; };
  }, [code]);

  const fit = useCallback(() => {
    const el = canvas.current;
    if (!el || !size.w) return;
    const k = Math.min(1, Math.min((el.clientWidth - 48) / size.w, (el.clientHeight - 48) / size.h));
    setView({ k, x: (el.clientWidth - size.w * k) / 2, y: (el.clientHeight - size.h * k) / 2 });
  }, [size]);
  useEffect(fit, [fit]);

  const zoom = useCallback((factor: number, cx?: number, cy?: number) => {
    const el = canvas.current;
    setView((v) => {
      const k = Math.min(MAX, Math.max(MIN, v.k * factor));
      const px = cx ?? (el?.clientWidth ?? 0) / 2;
      const py = cy ?? (el?.clientHeight ?? 0) / 2;
      return { k, x: px - ((px - v.x) / v.k) * k, y: py - ((py - v.y) / v.k) * k };
    });
  }, []);

  // Wheel needs a non-passive listener so the page doesn't scroll underneath.
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoom(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoom, svg]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && nav(`/set/${id}`);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [nav, id]);

  if (!set) return <Navigate to="/library" replace />;

  const full = () => (document.fullscreenElement ? document.exitFullscreen() : canvas.current?.parentElement?.requestFullscreen());

  return (
    <div className="fullscreen" role="dialog" aria-label="Mind map">
      <div className="fs-head">
        <h1>{data?.title ?? set.name}</h1>
        <button className="icon-btn" aria-label="Close mind map" onClick={() => nav(`/set/${set.id}`)}><Icon name="x" /></button>
      </div>
      <div className="mm-frame">
        <div className="mm-bar">
          <button className="icon-btn" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}><Icon name="zoomOut" /></button>
          <span aria-live="polite">{Math.round(view.k * 100)}%</span>
          <button className="icon-btn" aria-label="Zoom in" onClick={() => zoom(1.25)}><Icon name="zoomIn" /></button>
          <button className="icon-btn" aria-label="Fit to screen" onClick={fit}><Icon name="fit" /></button>
          <button className="icon-btn" aria-label="Toggle full screen" onClick={full}><Icon name="panel" size={20} /></button>
        </div>
        {svg ? (
          <div
            ref={canvas}
            className={`mm-canvas ${drag ? "drag" : ""}`}
            onPointerDown={(e) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); last.current = { x: e.clientX, y: e.clientY }; setDrag(true); }}
            onPointerMove={(e) => {
              if (!drag) return;
              const dx = e.clientX - last.current.x;
              const dy = e.clientY - last.current.y;
              last.current = { x: e.clientX, y: e.clientY };
              setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
            }}
            onPointerUp={() => setDrag(false)}
            onPointerCancel={() => setDrag(false)}
          >
            <div className="mm-inner" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }} dangerouslySetInnerHTML={{ __html: svg }} />
          </div>
        ) : (
          <div className="mm-center">
            {error ? <div className="banner">{error}</div>
              : renderError ? (
                <>
                  <b style={{ color: "var(--bad)" }}>The mind map couldn't be drawn.</b>
                  <span>The model's diagram code had a syntax problem. Regenerate from the set page to try again.</span>
                  {code && <pre className="mm-code">{code}</pre>}
                </>
              )
              : data && !code ? <span>No mind map yet. Generate one from the set page.</span>
              : <><span className="spinner" /><span>Drawing the map…</span></>}
          </div>
        )}
      </div>
      <div className="mm-foot">Mind map · drag to move, pinch or ⌘/Ctrl + scroll to zoom</div>
    </div>
  );
}
