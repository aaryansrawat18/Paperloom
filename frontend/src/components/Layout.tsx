import { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Icon } from "./Icon";
import { Logo, Swatch } from "./ui";
import { streakOf, useSets, useStats } from "../store";

export default function Layout() {
  const sets = useSets();
  const stats = useStats();
  const streak = streakOf(stats);
  const [collapsed, setCollapsed] = useState(false);

  return (
    <div className={`shell ${collapsed ? "collapsed" : ""}`}>
      <aside className="sidebar" aria-label="Sidebar">
        <div className="sidebar-top">
          <Link to="/home" aria-label="Paperloom home"><Logo /></Link>
          <button className="icon-btn" aria-label="Hide sidebar" onClick={() => setCollapsed(true)}><Icon name="panel" /></button>
        </div>
        <div className="new-set">
          <Link to="/create" className="btn" style={{ borderBottomWidth: 4 }}>
            <span className="plus-dot"><Icon name="plus" size={20} /></span> New set
          </Link>
          <small>{sets.length === 0 ? "Make your first set" : `${sets.length} ${sets.length === 1 ? "set" : "sets"} in your library`}</small>
        </div>
        <nav className="nav" aria-label="Main">
          <NavLink to="/home"><span className="emoji">🏠</span> Home</NavLink>
          <NavLink to="/library"><span className="emoji">📚</span> Library</NavLink>
        </nav>
        <div className="side-divider" />
        <div className="side-label"><span>Recent</span></div>
        <div className="side-list">
          {sets.length === 0 && <p className="side-empty">Sets you make show up here.</p>}
          {sets.slice(0, 6).map((s) => (
            <NavLink key={s.id} to={`/set/${s.id}`} title={s.name}>
              <Swatch id={s.id} /> <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{s.name}</span>
            </NavLink>
          ))}
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          {collapsed && (
            <button className="icon-btn" aria-label="Show sidebar" onClick={() => setCollapsed(false)}><Icon name="panel" /></button>
          )}
          <SetSearch />
          <div className="top-right">
            <div className="pill" title={streak.todayCounts ? "Streak is safe for today" : "Answer a question to keep your streak"}>
              <span className="emoji">🔥</span> {streak.days}
            </div>
            <div className="pill" title="Experience points"><span className="emoji">⚡</span> {stats.xp} XP</div>
            <div className="avatar" aria-label="Your profile">P</div>
          </div>
        </header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  );
}

function SetSearch() {
  const sets = useSets();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [hot, setHot] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const box = useRef<HTMLDivElement>(null);

  const hits = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? sets.filter((s) => s.name.toLowerCase().includes(n)) : sets.slice(0, 5);
  }, [q, sets]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
      }
    };
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", key);
    document.addEventListener("mousedown", away);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("mousedown", away);
    };
  }, []);

  const go = (id: string) => {
    setOpen(false);
    setQ("");
    input.current?.blur();
    nav(`/set/${id}`);
  };

  return (
    <div className="search" ref={box}>
      <span className="ico"><Icon name="search" size={20} /></span>
      <input
        ref={input}
        value={q}
        placeholder="Search sets"
        aria-label="Search sets"
        onFocus={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setHot(0); setOpen(true); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHot((h) => Math.min(h + 1, hits.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setHot((h) => Math.max(h - 1, 0)); }
          if (e.key === "Enter" && hits[hot]) go(hits[hot].id);
          if (e.key === "Escape") { setOpen(false); input.current?.blur(); }
        }}
      />
      <span className="kbd">⌘K</span>
      {open && (
        <div className="search-results" role="listbox">
          {hits.length === 0 && <div className="none">No set matches “{q}”.</div>}
          {hits.map((s, i) => (
            <a key={s.id} href={`/set/${s.id}`} className={i === hot ? "hot" : ""} onMouseEnter={() => setHot(i)} onClick={(e) => { e.preventDefault(); go(s.id); }}>
              <Swatch id={s.id} /> {s.name}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
