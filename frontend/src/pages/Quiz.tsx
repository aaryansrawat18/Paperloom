import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useSetData } from "../data";
import { recordAnswer, recordQuiz, useSet, useStats, type SetRef } from "../store";
import type { QuizQuestion } from "../api";
import { Icon } from "../components/Icon";
import { Gecko } from "../components/ui";

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export default function QuizPage() {
  const { id } = useParams();
  const set = useSet(id);
  const [params] = useSearchParams();
  if (!set) return <Navigate to="/library" replace />;
  // `key` restarts the round whenever the link changes (full quiz, review, play again).
  return <QuizRound key={params.toString()} set={set} review={params.get("mode") === "review"} />;
}

function QuizRound({ set, review }: { set: SetRef; review: boolean }) {
  const nav = useNavigate();
  const { data, error } = useSetData(set);
  const stats = useStats();
  const questions = data?.quiz?.content.questions;

  const prior = stats.results[set.id];
  const startIdx = useMemo(() => {
    if (!questions) return [];
    const all = questions.map((_, i) => i);
    if (review && prior) {
      const valid = prior.missed.filter((i) => i < questions.length);
      return valid.length ? valid : all;
    }
    return all;
    // Only compute once per round: results change as we play.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions]);

  const [queue, setQueue] = useState<number[] | null>(null);
  const [pos, setPos] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const [run, setRun] = useState(0);
  const [missedFirst, setMissedFirst] = useState<Set<number>>(new Set());
  const [everMissed, setEverMissed] = useState<Set<number>>(new Set());
  const [xp, setXp] = useState(0);
  const finished = useRef(false);

  useEffect(() => {
    if (questions && queue === null && startIdx.length) setQueue(shuffle(startIdx));
  }, [questions, queue, startIdx]);

  // Options are shuffled once per question so the correct answer isn't always in the same slot.
  const orders = useMemo(() => questions?.map((q) => shuffle(q.options)) ?? [], [questions]);

  const exit = () => nav(`/set/${set.id}`);
  const q: QuizQuestion | undefined = queue && questions ? questions[queue[pos]] : undefined;
  const qIdx = queue?.[pos];
  const done = !!queue && pos >= queue.length;

  const choose = useCallback(
    (option: string) => {
      if (picked !== null || !q || qIdx === undefined || !queue) return;
      const correct = option === q.correct_answer;
      const newRun = correct ? run + 1 : 0;
      const fixed = correct && (review || everMissed.has(qIdx));
      setPicked(option);
      setRun(newRun);
      recordAnswer(correct, newRun, fixed);
      if (correct) setXp((x) => x + 10);
      else {
        setEverMissed((s) => new Set(s).add(qIdx));
        // First slip counts against the score; every slip puts the question back at the end.
        if (!queue.slice(0, pos).includes(qIdx)) setMissedFirst((s) => new Set(s).add(qIdx));
        setQueue([...queue, qIdx]);
      }
    },
    [picked, q, qIdx, queue, run, review, everMissed, pos],
  );

  const next = useCallback(() => {
    if (picked === null) return;
    setPicked(null);
    setPos((p) => p + 1);
  }, [picked]);

  // Keyboard: 1-4 answer, Enter/Space continue, Esc leaves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || !q || qIdx === undefined) return;
      const n = Number(e.key);
      if (picked === null && n >= 1 && n <= orders[qIdx].length) choose(orders[qIdx][n - 1]);
      else if (picked !== null && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); next(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, next, done, q, qIdx, orders, picked]);

  // Save the result once the last question is behind us.
  const total = questions?.length ?? 0;
  const roundTotal = startIdx.length;
  const stillMissed = [...missedFirst];
  // A review only replays some questions; the old misses it didn't replay stay missed.
  const carried = review && prior ? prior.missed.filter((i) => !startIdx.includes(i)) : [];
  const newMissed = [...new Set([...carried, ...stillMissed])];
  const pct = total ? Math.round(((total - newMissed.length) / total) * 100) : 0;
  useEffect(() => {
    if (!done || finished.current || !roundTotal) return;
    finished.current = true;
    recordQuiz(set.id, { pct: Math.max(0, Math.min(100, pct)), total, missed: newMissed }, stillMissed.length === 0 ? 20 : 0);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const title = data?.quiz?.content.title ?? set.name;

  return (
    <div className="fullscreen" role="dialog" aria-label={`Quiz: ${title}`}>
      <div className="quiz-top">
        <div className="side" />
        {queue && !done ? (
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={queue.length} aria-valuenow={pos}>
            <i style={{ width: `${Math.max(4, (pos / queue.length) * 100)}%` }} />
            <em style={{ left: `calc(${(pos / queue.length) * 100}% )` }}>{Math.min(pos + 1, queue.length)} / {queue.length}</em>
          </div>
        ) : <div />}
        <div className="side end">
          {run >= 2 && <span className="run" title="Right answers in a row">🔥 {run}</span>}
          <button className="icon-btn" style={{ border: 0 }} aria-label="Close quiz" onClick={exit}><Icon name="x" /></button>
        </div>
      </div>

      {error && <div className="quiz-body"><div className="quiz-inner"><div className="banner">{error}</div></div></div>}
      {!error && !data && <div className="quiz-body"><div className="quiz-inner"><div className="skeleton" style={{ height: 300 }} /></div></div>}
      {data && !questions && (
        <div className="quiz-body"><div className="result"><h1>No quiz yet</h1><p className="note">Generate one from the set page.</p><div className="stack" style={{ marginTop: 20 }}><Link className="btn primary" to={`/set/${set.id}`}>Back to the set</Link></div></div></div>
      )}

      {q && qIdx !== undefined && !done && (
        <>
          <div className="quiz-body">
            <div className="quiz-inner">
              <h1 className="q-text">{q.question}</h1>
              <div className="answers" role="group" aria-label="Answers">
                {orders[qIdx].map((o, i) => {
                  const state = picked === null ? "" : o === q.correct_answer ? "ok" : o === picked ? "no" : "dim";
                  return (
                    <button key={o} className={`answer ${state}`} disabled={picked !== null} onClick={() => choose(o)}>
                      <span>{o}</span><span className="key" aria-hidden="true">{i + 1}</span>
                    </button>
                  );
                })}
              </div>
              {queue && pos >= startIdx.length && picked === null && <p className="q-redo">Another go at one you missed</p>}
            </div>
          </div>
          <div className={`quiz-foot ${picked === null ? "" : picked === q.correct_answer ? "good" : "bad"}`}>
            {picked !== null ? (
              <div className="feedback">
                <div>
                  <h3 className={picked === q.correct_answer ? "good-t" : "bad-t"}>{picked === q.correct_answer ? "Correct! +10 XP" : "Not quite"}</h3>
                  {picked !== q.correct_answer && <p><b>Answer:</b> {q.correct_answer}</p>}
                  <p>{q.explanation}</p>
                </div>
                <button className="btn primary" onClick={next} autoFocus>Continue</button>
              </div>
            ) : <span className="note" style={{ margin: 0 }}>Pick an answer, or press 1–4</span>}
          </div>
        </>
      )}

      {done && (
        <div className="quiz-body">
          <div className="result">
            <Gecko mood={pct >= 60 ? "wow" : "sad"} />
            <h1>{pct === 100 ? "Perfect!" : pct >= 60 ? "Nice work!" : "Good effort"}</h1>
            <p className="note" style={{ fontSize: 17 }}>{stillMissed.length ? "The ones you missed are saved for a quick review." : "No mistakes to fix."}</p>
            <div className="score">
              <div><b>{Math.max(0, Math.min(100, pct))}%</b><small>score</small></div>
              <div><b>{roundTotal - stillMissed.length}/{roundTotal}</b><small>first try</small></div>
              <div><b>+{xp + (stillMissed.length === 0 ? 20 : 0)}</b><small>XP</small></div>
            </div>
            <div className="stack">
              {newMissed.length > 0 && <Link className="btn primary" replace to={`/set/${set.id}/quiz?mode=review`}>🩹 Review {newMissed.length} {newMissed.length === 1 ? "mistake" : "mistakes"}</Link>}
              <Link className={`btn ${newMissed.length ? "" : "primary"}`} replace to={`/set/${set.id}/quiz?mode=all&r=${Date.now()}`}>Play again</Link>
              <button className="btn ghost" onClick={exit}>Back to set</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
