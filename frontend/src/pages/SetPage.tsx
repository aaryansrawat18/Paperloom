import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { api, type Difficulty } from "../api";
import { invalidate, useSetData } from "../data";
import { useSet, useStats, type SetRef } from "../store";
import { Icon } from "../components/Icon";
import { Gecko, Menu, Modal, Tile, ago, sourceEmoji, useToast } from "../components/ui";
import { useSetDialogs } from "../components/SetActions";
import SourceForm, { MODE_INFO, uploadMaterial, type Material, type Mode } from "../components/SourceForm";
import { GenerateOptions } from "./Create";

export default function SetPage() {
  const { id } = useParams();
  const set = useSet(id);
  if (!set) {
    return (
      <div className="container narrow">
        <div className="empty">
          <div className="big">🔍</div>
          <h2>Set not found</h2>
          <p>This browser doesn't have that set. Sets are tied to the browser that created them.</p>
          <Link to="/library" className="btn primary">Back to your library</Link>
        </div>
      </div>
    );
  }
  return <SetView set={set} />;
}

function SetView({ set }: { set: SetRef }) {
  const { data, error, refresh } = useSetData(set);
  const stats = useStats();
  const toast = useToast();
  const nav = useNavigate();
  const loc = useLocation();
  const dialogs = useSetDialogs();
  const [adding, setAdding] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("intermediate");
  const [count, setCount] = useState(10);
  const [busy, setBusy] = useState(false);
  const [genError, setGenError] = useState("");
  const fresh = (loc.state as { fresh?: boolean; mindMapError?: string } | null) ?? null;

  useEffect(() => {
    if (fresh?.fresh) {
      toast("Your set is ready 🎉");
      nav(loc.pathname, { replace: true, state: fresh.mindMapError ? { mindMapError: fresh.mindMapError } : null });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const quiz = data?.quiz?.content;
  const total = quiz?.questions.length ?? 0;
  const result = stats.results[set.id];
  const missed = result?.missed.length ?? 0;
  const base = `/set/${set.id}`;

  const regenerate = async () => {
    setBusy(true);
    setGenError("");
    try {
      const res = await api.generate(set.token, ["quiz", "mind_map"], difficulty, count);
      const failed = Object.entries(res.results).filter(([, o]) => !o.artifact_id).map(([k, o]) => `${k === "quiz" ? "Quiz" : "Mind map"}: ${o.error}`);
      await refresh();
      if (failed.length) setGenError(failed.join(" · "));
      else toast("Fresh quiz and mind map ready");
    } catch (e) {
      setGenError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container narrow">
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 14, position: "relative", height: 44 }}>
        <Menu label="Set options">
          <button onClick={() => dialogs.rename(set)}><Icon name="edit" size={18} /> Rename</button>
          <button onClick={() => setAdding(true)}><Icon name="plus" size={18} /> Add material</button>
          <hr />
          <button className="danger" onClick={() => dialogs.remove(set)}><Icon name="trash" size={18} /> Remove from library</button>
        </Menu>
      </div>

      {(error || data?.gone) && (
        <div className="banner" role="alert">
          <span>{data?.gone ? "The server no longer recognises this set's access token, so it can't be opened." : error}</span>
          {!data?.gone && <button className="btn sm" onClick={refresh}>Retry</button>}
        </div>
      )}
      {fresh?.mindMapError && <div className="banner">The mind map failed: {fresh.mindMapError}</div>}

      <HeroBlock set={set} title={data?.title} />
      <h1 className="set-title">{data?.title ?? set.name}</h1>
      {data?.title && data.title !== set.name && <p className="note" style={{ marginTop: -6, marginBottom: 14 }}>Set name: {set.name}</p>}

      {!data && !error && <div className="skeleton" style={{ height: 150 }} />}

      {data && (
        <>
          {quiz ? (
            <>
              <div className="gecko-line">
                <Gecko />
                <div className="bubble">{missed ? `${missed} slip-ups from last time. Redo them while they're fresh?` : `${total} questions lined up. Anything you miss returns at the end.`}</div>
              </div>
              <Link to={`${base}/quiz`} className="big-action" style={{ display: "flex" }}>
                <span className="em">🧠</span>
                <div><h3>{result ? "Practice again" : `Take the ${total}-question quiz`}</h3><small>Roughly {Math.max(1, Math.round(total * 0.5))} min</small></div>
                <span className="go"><Icon name="play" size={26} /></span>
              </Link>
              {missed > 0 && (
                <Link to={`${base}/quiz?mode=review`} className="big-action small" style={{ display: "flex" }}>
                  <span className="em" style={{ fontSize: 34 }}>🩹</span>
                  <div><h3>Redo {missed} missed {missed === 1 ? "question" : "questions"}</h3><small>Last score {result!.pct}%</small></div>
                </Link>
              )}
            </>
          ) : (
            !data.gone && (
              <div className="panel" style={{ marginBottom: 14 }}>
                <b style={{ fontSize: 20 }}>No quiz yet</b>
                <p className="note" style={{ marginTop: 6 }}>{data.sources.length ? "Generate one from your material below." : "Add some material first, then generate a quiz."}</p>
              </div>
            )
          )}

          <div className="big-grid" style={{ marginTop: 14 }}>
            {data.mindMap ? (
              <Link to={`${base}/mindmap`} className="big-action small" style={{ display: "flex" }}>
                <span className="em" style={{ fontSize: 38 }}>🗺️</span>
                <div><h3>Mind map</h3><small>Explore how the topics link up</small></div>
              </Link>
            ) : (
              <div className="big-action small" style={{ opacity: 0.5 }}><span className="em" style={{ fontSize: 38 }}>🗺️</span><div><h3>Mind map</h3><small>Not generated yet</small></div></div>
            )}
            {data.sources.length > 0 ? (
              <Link to={`${base}/chat`} className="big-action small" style={{ display: "flex" }}>
                <span className="em" style={{ fontSize: 38 }}>💬</span>
                <div><h3>Ask Paperloom</h3><small>Questions answered from your sources</small></div>
              </Link>
            ) : (
              <div className="big-action small" style={{ opacity: 0.5 }}><span className="em" style={{ fontSize: 38 }}>💬</span><div><h3>Ask Paperloom</h3><small>Add material to chat</small></div></div>
            )}
          </div>

          <h2 className="section-title" style={{ marginTop: 40 }}>Material</h2>
          <div className="stack" style={{ gap: 10 }}>
            {data.sources.map((s) => (
              <div className="src-row" key={s.id}>
                <span className="em">{sourceEmoji(s.source_type)}</span>
                <div className="grow"><span>{s.filename}</span><small>{s.source_type} · {ago(s.created_at)}</small></div>
              </div>
            ))}
            {data.sources.length === 0 && <p className="note">Nothing here yet.</p>}
            <div><button className="btn sm" onClick={() => setAdding(true)}><Icon name="plus" size={16} /> Add material</button></div>
          </div>

          <h2 className="section-title" style={{ marginTop: 40 }}>{quiz ? "Make a new quiz" : "Generate"}</h2>
          <div className="panel">
            <GenerateOptions difficulty={difficulty} count={count} onDifficulty={setDifficulty} onCount={setCount} />
            {genError && <div className="err" role="alert">{genError}</div>}
            <div className="actions">
              <span className="note" style={{ margin: 0 }}>{busy ? "This takes a minute or so…" : "Replaces the current quiz and mind map."}</span>
              <button className="btn primary" disabled={busy || data.sources.length === 0 || data.gone} onClick={regenerate}>
                {busy ? <><span className="spinner" /> Working…</> : <><Icon name="refresh" size={18} /> {quiz ? "Regenerate" : "Generate"}</>}
              </button>
            </div>
          </div>

          {quiz && (
            <>
              <h2 className="section-title" style={{ marginTop: 40 }}>Quiz</h2>
              <div className="q-list">
                {quiz.questions.map((q, i) => (
                  <details className="q-item" key={i}>
                    <summary><span className="num">{i + 1}</span>{q.question}</summary>
                    <div className="body">
                      <ul>{q.options.map((o) => <li key={o} className={o === q.correct_answer ? "ok" : ""}>{o}</li>)}</ul>
                      <p>{q.explanation}</p>
                    </div>
                  </details>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {adding && <AddMaterial set={set} onClose={() => setAdding(false)} onAdded={async () => { invalidate(set.id); await refresh(); toast("Material added. Regenerate to use it in a new quiz."); setAdding(false); }} />}
      {dialogs.node}
    </div>
  );
}

function HeroBlock({ set, title }: { set: SetRef; title?: string }) {
  return (
    <div className="set-hero">
      <Tile id={set.id} name={title ?? set.name} />
    </div>
  );
}

function AddMaterial({ set, onClose, onAdded }: { set: SetRef; onClose: () => void; onAdded: () => void }) {
  const [mode, setMode] = useState<Mode>("file");
  const [items, setItems] = useState<Material[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const go = async () => {
    setBusy(true);
    setErr("");
    try {
      await uploadMaterial(set.token, items);
      onAdded();
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <Modal title="Add material" onClose={onClose}>
      <div className="choice" style={{ margin: "14px 0 18px", flexWrap: "wrap" }}>
        {(Object.keys(MODE_INFO) as Mode[]).map((m) => (
          <button key={m} className={mode === m ? "on" : ""} onClick={() => { setMode(m); setItems([]); }}>{MODE_INFO[m].emoji} {MODE_INFO[m].short}</button>
        ))}
      </div>
      <SourceForm key={mode} mode={mode} onChange={(list) => setItems(list)} />
      {err && <div className="err" role="alert">{err}</div>}
      <div className="actions">
        <button className="btn ghost" onClick={onClose}>Cancel</button>
        <button className="btn primary" disabled={busy || items.length === 0} onClick={go}>{busy ? <><span className="spinner" /> Reading…</> : "Add"}</button>
      </div>
    </Modal>
  );
}
