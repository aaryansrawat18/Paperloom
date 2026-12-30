import { useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, type Difficulty } from "../api";
import { invalidate } from "../data";
import { addSet } from "../store";
import { Icon } from "../components/Icon";
import SourceForm, { MODE_INFO, uploadMaterial, type Material, type Mode } from "../components/SourceForm";

type StepState = "todo" | "now" | "done" | "fail";

export const DIFFICULTIES: { id: Difficulty; label: string }[] = [
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
];

export function GenerateOptions({
  difficulty, count, onDifficulty, onCount,
}: { difficulty: Difficulty; count: number; onDifficulty: (d: Difficulty) => void; onCount: (n: number) => void }) {
  return (
    <div className="opts-row">
      <div>
        <label className="lbl" id="lbl-diff">Difficulty</label>
        <div className="choice" role="radiogroup" aria-labelledby="lbl-diff">
          {DIFFICULTIES.map((d) => (
            <button key={d.id} type="button" role="radio" aria-checked={difficulty === d.id} className={difficulty === d.id ? "on" : ""} onClick={() => onDifficulty(d.id)}>{d.label}</button>
          ))}
        </div>
      </div>
      <div>
        <label className="lbl" id="lbl-count">Questions</label>
        <div className="choice" role="radiogroup" aria-labelledby="lbl-count">
          {[5, 10, 15, 20].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={count === n} className={count === n ? "on" : ""} onClick={() => onCount(n)}>{n}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Create() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const initial = params.get("mode") as Mode | null;
  const [mode, setMode] = useState<Mode | null>(initial && initial in MODE_INFO ? initial : null);
  const [items, setItems] = useState<Material[]>([]);
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [difficulty, setDifficulty] = useState<Difficulty>("intermediate");
  const [count, setCount] = useState(10);
  const [phase, setPhase] = useState<"form" | "run">("form");
  const [steps, setSteps] = useState<StepState[]>(["todo", "todo", "todo"]);
  const [error, setError] = useState("");
  // Kept between attempts so a retry doesn't create a second workspace.
  const created = useRef<{ id: string; token: string } | null>(null);
  const aborted = useRef(false);

  const set = (i: number, s: StepState) => setSteps((cur) => cur.map((c, j) => (j === i ? s : c)));
  const close = () => { aborted.current = true; nav(-1); };

  const run = async () => {
    setError("");
    setPhase("run");
    setSteps(["todo", "todo", "todo"]);
    let step = 0;
    try {
      set(0, "now");
      if (!created.current) {
        const w = await api.createWorkspace(name.trim() || "My set");
        created.current = { id: w.id, token: w.access_token };
        // Save the token before anything else can fail: it is the only way back in.
        addSet({ id: w.id, name: w.name, token: w.access_token, createdAt: w.created_at });
      }
      const { id, token } = created.current;
      set(0, "done");

      step = 1;
      set(1, "now");
      await uploadMaterial(token, items);
      set(1, "done");

      step = 2;
      set(2, "now");
      const res = await api.generate(token, ["quiz", "mind_map"], difficulty, count);
      invalidate(id);
      const quiz = res.results.quiz;
      if (!quiz?.artifact_id) throw new Error(quiz?.error ?? "The quiz could not be generated.");
      set(2, "done");
      if (!aborted.current) nav(`/set/${id}`, { replace: true, state: { fresh: true, mindMapError: res.results.mind_map?.error } });
    } catch (e) {
      set(step, "fail");
      setError((e as Error).message);
    }
  };

  const ready = items.length > 0 && name.trim().length > 0;
  const chosen = mode ? MODE_INFO[mode] : null;

  return (
    <div className="create-wrap">
      <button className="icon-btn close" aria-label="Close" onClick={close}><Icon name="x" /></button>
      <div className="create-card">
        {phase === "run" ? (
          <>
            <h1>Building “{name.trim() || "your set"}”</h1>
            <div className="panel">
              <p style={{ color: "var(--muted)" }}>Reading and indexing can take a minute or two for big files. Keep this tab open.</p>
              <div className="steps" aria-live="polite">
                {["Create your set", `Read ${items.length === 1 ? "your material" : `${items.length} sources`}`, "Write the quiz and draw the mind map"].map((label, i) => (
                  <div key={label} className={`step ${steps[i]}`}><span className="dot">{steps[i] === "done" ? "✓" : steps[i] === "fail" ? "!" : ""}</span>{label}</div>
                ))}
              </div>
              {error && (
                <>
                  <div className="err" role="alert">{error}</div>
                  <div className="actions">
                    <button className="btn ghost" onClick={() => setPhase("form")}>Back</button>
                    <div style={{ display: "flex", gap: 10 }}>
                      {created.current && steps[2] === "fail" && <Link className="btn" to={`/set/${created.current.id}`}>Open set anyway</Link>}
                      <button className="btn primary" onClick={run}><Icon name="refresh" size={18} /> Try again</button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        ) : !mode ? (
          <>
            <h1>Where is your material?</h1>
            <div className="big-two">
              {(["file", "text"] as const).map((m) => (
                <button key={m} className="big-opt" onClick={() => setMode(m)}>
                  <span className="em">{MODE_INFO[m].emoji}</span>
                  <b>{MODE_INFO[m].title}</b>
                  <span>{MODE_INFO[m].hint}</span>
                </button>
              ))}
            </div>
            <div className="list-opts">
              {(["audio", "url"] as const).map((m) => (
                <button key={m} className="list-opt" onClick={() => setMode(m)}>
                  <span className="em">{MODE_INFO[m].emoji}</span>
                  <span><b>{MODE_INFO[m].title}</b><small>{MODE_INFO[m].hint}</small></span>
                  <span className="chev"><Icon name="chevron" /></span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <h1>{chosen!.emoji} {chosen!.title}</h1>
            <div className="panel">
              <SourceForm
                mode={mode}
                onChange={(list, suggested) => {
                  setItems(list);
                  if (!nameTouched) setName(suggested);
                }}
              />
              <label className="lbl" htmlFor="set-name">Name your set</label>
              <input id="set-name" className="field plain" maxLength={100} value={name} onChange={(e) => { setName(e.target.value); setNameTouched(true); }} placeholder="e.g. Cell biology, chapter 3" />
              <GenerateOptions difficulty={difficulty} count={count} onDifficulty={setDifficulty} onCount={setCount} />
              <div className="actions">
                <button className="btn ghost" onClick={() => { setMode(null); setItems([]); setName(""); setNameTouched(false); }}><Icon name="back" size={18} /> Back</button>
                <button className="btn primary" disabled={!ready} onClick={run}>Make my set</button>
              </div>
              <p className="note">Uploads are sent to the Paperloom server and processed by AI models. Don't add anything private you wouldn't share with them.</p>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
