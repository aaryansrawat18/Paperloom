import { Link } from "react-router-dom";
import { useSetData } from "../data";
import { dailyOf, streakOf, useSets, useStats, type SetRef } from "../store";
import { Gecko, Ring, Tile, ago } from "../components/ui";

export default function Home() {
  const sets = useSets();
  const stats = useStats();
  const daily = dailyOf(stats);
  const streak = streakOf(stats);

  // Pick up here: the most recent set with mistakes to fix, else one never attempted, else the newest.
  const withMisses = sets.filter((s) => (stats.results[s.id]?.missed.length ?? 0) > 0)
    .sort((a, b) => +new Date(stats.results[b.id].at) - +new Date(stats.results[a.id].at))[0];
  const untouched = sets.find((s) => !stats.results[s.id]);
  const next = withMisses ?? untouched ?? sets[0];

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return stats.activeDays.includes(d.toLocaleDateString("en-CA"));
  });

  const quests = [
    { icon: "❓", label: "Answer 15 today", have: daily.answered, need: 15 },
    { icon: "🌟", label: "Five-answer hot streak", have: daily.bestRun, need: 5 },
    { icon: "🩹", label: "Redeem 3 slip-ups", have: daily.fixed, need: 3 },
  ];
  const allDone = quests.every((q) => q.have >= q.need);

  return (
    <div className="container">
      <div className="welcome">
        <h1 className="page-title">{greeting()}!</h1>
        <div className="avatar xl" aria-hidden="true">P</div>
      </div>

      <div className="home-grid">
        <div className="home-col">
          {next ? <StudyNext set={next} /> : <FirstRun />}

          <section className="quests" aria-label="Daily goals">
            <h2>Daily goals</h2>
            <div className="quest-track">
              {quests.map((q) => {
                const done = q.have >= q.need;
                return (
                  <div key={q.label} className={`quest ${done ? "done" : ""}`}>
                    <div className="node">{done ? "✓" : q.icon}</div>
                    <b>{q.label}</b>
                    <small>{Math.min(q.have, q.need)}/{q.need}</small>
                  </div>
                );
              })}
              <div className={`quest ${allDone ? "done" : ""}`}>
                <div className="node">🎁</div>
                <b>Bonus</b>
                <small>{allDone ? "Earned!" : "Finish all three"}</small>
              </div>
            </div>
          </section>

          {sets.length > 0 && (
            <section className="card pad">
              <h2 className="section-title" style={{ marginTop: 0 }}>Your sets</h2>
              <div className="mini-list">
                {sets.slice(0, 5).map((s) => (
                  <Link to={`/set/${s.id}`} key={s.id}>
                    <Tile id={s.id} name={s.name} size="sm" />
                    <div><b style={{ fontWeight: 500 }}>{s.name}</b><small>{ago(s.createdAt)}</small></div>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>

        <div className="home-col">
          <div className="streak-card">
            <span style={{ fontSize: 44 }}>🔥</span>
            <div>
              <div className="num">{streak.days}</div>
              <small>day streak · {streak.todayCounts ? "today counts" : "answer one question to count today"}</small>
            </div>
            <div className="week" aria-label="Last 7 days">{week.map((on, i) => <i key={i} className={on ? "on" : ""} />)}</div>
          </div>
          <div className="xp-card">
            <div>
              <small>Total experience</small>
              <div className="n"><span>⚡</span>{stats.xp}</div>
            </div>
            <Link to="/create" className="btn white">New set</Link>
          </div>
        </div>
      </div>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function FirstRun() {
  return (
    <div className="study-next">
      <div className="eyebrow">Get started</div>
      <h2>Study smarter from your own material</h2>
      <div className="gecko-say">
        <Gecko />
        <div className="bubble">Drop in a PDF, notes or a link and I'll build the quiz, the mind map and a tutor you can chat with.</div>
      </div>
      <Link to="/create" className="btn white">Make your first set</Link>
    </div>
  );
}

function StudyNext({ set }: { set: SetRef }) {
  const stats = useStats();
  const { data } = useSetData(set);
  const result = stats.results[set.id];
  const missed = result?.missed.length ?? 0;
  const hasQuiz = !!data?.quiz;
  const mastered = result ? result.pct : 0;
  const line = !result ? "New set, untouched. Find out what sticks."
    : missed ? `${missed} slip-ups waiting. Ready to redeem them?`
    : "You got everything right. Go again to lock it in?";
  const [to, label, xp] = missed
    ? [`/set/${set.id}/quiz?mode=review`, "Redo missed questions", missed * 10]
    : [`/set/${set.id}/quiz`, result ? "Practice again" : "Take the quiz", (data?.quiz?.content.questions.length ?? 10) * 10];
  return (
    <div className="study-next">
      <div className="study-top">
        <Tile id={set.id} name={set.name} size="sm" />
        <div><div className="eyebrow">Pick up here</div><h2>{data?.title ?? set.name}</h2></div>
      </div>
      <div className="study-split">
        <div>
          <div className="gecko-say"><Gecko /><div className="bubble">{line}</div></div>
          {hasQuiz
            ? <Link to={to} className="btn white">▶ {label} <span className="badge">⚡ +{xp} XP</span></Link>
            : <Link to={`/set/${set.id}`} className="btn white">Open set</Link>}
        </div>
        <div className="vr" />
        <div className="mastery">
          <Ring pct={mastered} size={110} />
          <div><strong>{result ? "last score" : "not tried"}</strong><small>{result ? `${missed} to fix` : "no attempts yet"}</small></div>
        </div>
      </div>
    </div>
  );
}
