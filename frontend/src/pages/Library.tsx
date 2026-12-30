import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useSetData } from "../data";
import { useSets, useStats, type SetRef } from "../store";
import { Icon } from "../components/Icon";
import { Menu, Tile, ago, sourceEmoji } from "../components/ui";
import { useSetDialogs } from "../components/SetActions";


type Sort = "newest" | "oldest" | "az";

export default function Library() {
  const sets = useSets();
  const [tab, setTab] = useState<"sets" | "uploads">("sets");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const dialogs = useSetDialogs();

  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = sets.filter((s) => !n || s.name.toLowerCase().includes(n));
    if (sort === "az") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    const byDate = [...list].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    return sort === "oldest" ? byDate.reverse() : byDate;
  }, [sets, q, sort]);

  return (
    <div className="container">
      <div className="page-head">
        <h1 className="page-title">My Library</h1>
        <div className="seg" role="tablist">
          <button role="tab" aria-selected={tab === "sets"} className={tab === "sets" ? "on" : ""} onClick={() => setTab("sets")}>📁 Sets</button>
          <button role="tab" aria-selected={tab === "uploads"} className={tab === "uploads" ? "on" : ""} onClick={() => setTab("uploads")}><Icon name="upload" size={20} /> Uploads</button>
        </div>
      </div>

      {sets.length === 0 ? (
        <div className="empty">
          <div className="big">📚</div>
          <h2>Your library is empty</h2>
          <p>Upload a PDF, paste some notes or drop in a web link and Paperloom turns it into a quiz, a mind map and a chat tutor.</p>
          <Link to="/create" className="btn primary">Make your first set</Link>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <div className="field-wrap">
              <span className="ico"><Icon name="search" size={20} /></span>
              <input className="field" placeholder={tab === "sets" ? "Search your library…" : "Search your uploads…"} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search your library" />
            </div>
            {tab === "sets" && (
              <select className="field" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sort">
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="az">A → Z</option>
              </select>
            )}
          </div>
          {tab === "sets" ? (
            <div className="stack" style={{ gap: 18 }}>
              {shown.map((s) => <SetCard key={s.id} set={s} onRename={() => dialogs.rename(s)} onRemove={() => dialogs.remove(s)} />)}
              {shown.length === 0 && <p className="note">Nothing matches “{q}”.</p>}
            </div>
          ) : (
            <div className="stack">
              {shown.map((s) => <UploadGroup key={s.id} set={s} query={q} />)}
            </div>
          )}
        </>
      )}
      {dialogs.node}
    </div>
  );
}

function SetCard({ set, onRename, onRemove }: { set: SetRef; onRename: () => void; onRemove: () => void }) {
  const { data } = useSetData(set);
  const stats = useStats();
  const result = stats.results[set.id];
  const title = data?.title && data.title !== set.name ? data.title : null;
  return (
    <Link to={`/set/${set.id}`} className="row-card">
      <Tile id={set.id} name={set.name} />
      <div className="info">
        <h3>{set.name}</h3>
        <p className="desc">
          {data?.gone ? "This set can't be opened any more: the server no longer knows its access token."
            : data ? [title, data.sources.length ? data.sources.map((s) => s.filename).join(", ") : "No material yet"].filter(Boolean).join(" · ")
            : "Loading…"}
        </p>
        <div className="chips">
          {data?.gone && <span className="chip warn">Unavailable</span>}
          {data?.quiz && <span className="chip">{data.quiz.content.questions.length} questions</span>}
          {data?.mindMap && <span className="chip">Mind map</span>}
          {data && !data.quiz && !data.gone && <span className="chip warn">Quiz not generated</span>}
          {result && <span className={`chip ${result.missed.length ? "warn" : "lime"}`}>Best {result.pct}%</span>}
          <span className="chip">{ago(set.createdAt)}</span>
        </div>
      </div>
      <Menu label={`Options for ${set.name}`}>
        <button onClick={onRename}><Icon name="edit" size={18} /> Rename</button>
        <hr />
        <button className="danger" onClick={onRemove}><Icon name="trash" size={18} /> Remove from library</button>
      </Menu>
    </Link>
  );
}

function UploadGroup({ set, query }: { set: SetRef; query: string }) {
  const { data } = useSetData(set);
  const n = query.trim().toLowerCase();
  const list = (data?.sources ?? []).filter((s) => !n || s.filename.toLowerCase().includes(n));
  if (data && list.length === 0) return null;
  return (
    <div>
      <h3 style={{ fontSize: 20, margin: "10px 0" }}><Link to={`/set/${set.id}`}>{set.name}</Link></h3>
      <div className="stack" style={{ gap: 10 }}>
        {!data && <div className="skeleton" style={{ height: 56 }} />}
        {list.map((s) => (
          <div className="src-row" key={s.id}>
            <span className="em">{sourceEmoji(s.source_type)}</span>
            <div className="grow"><span>{s.filename}</span><small>{s.source_type} · {ago(s.created_at)}</small></div>
          </div>
        ))}
      </div>
    </div>
  );
}
