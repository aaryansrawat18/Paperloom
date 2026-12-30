// Small cache of what the backend holds for each set, so the library, home and
// set pages don't refetch the same thing on every navigation.
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, type Artifact, type MindMapContent, type QuizContent, type Source } from "./api";
import type { SetRef } from "./store";

export interface SetData {
  quiz: Artifact<QuizContent> | null;
  mindMap: Artifact<MindMapContent> | null;
  sources: Source[];
  suggested: string[];
  title: string;
  /** The server says the token no longer opens a workspace. */
  gone: boolean;
}

const cache = new Map<string, SetData>();
const inflight = new Map<string, Promise<SetData>>();

const notFound = (e: unknown) => e instanceof ApiError && e.status === 404;

async function load(set: SetRef): Promise<SetData> {
  try {
    const [ws, sources, quiz, mindMap] = await Promise.all([
      api.getWorkspace(set.token),
      api.listSources(set.token),
      api.getQuiz(set.token).catch((e) => (notFound(e) ? null : Promise.reject(e))),
      api.getMindMap(set.token).catch((e) => (notFound(e) ? null : Promise.reject(e))),
    ]);
    return {
      quiz,
      mindMap,
      sources,
      suggested: ws.suggested_questions,
      title: quiz?.title ?? ws.name,
      gone: false,
    };
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      return { quiz: null, mindMap: null, sources: [], suggested: [], title: set.name, gone: true };
    }
    throw e;
  }
}

export function invalidate(id: string) {
  cache.delete(id);
  inflight.delete(id);
}

export function useSetData(set: SetRef | undefined) {
  const id = set?.id;
  const [data, setData] = useState<SetData | undefined>(id ? cache.get(id) : undefined);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!set) return;
    invalidate(set.id);
    setError(null);
    try {
      const p = load(set);
      inflight.set(set.id, p);
      const d = await p;
      cache.set(set.id, d);
      setData(d);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [set]);

  useEffect(() => {
    if (!set) return;
    const hit = cache.get(set.id);
    if (hit) {
      setData(hit);
      return;
    }
    setData(undefined);
    let live = true;
    const p = inflight.get(set.id) ?? load(set);
    inflight.set(set.id, p);
    p.then((d) => {
      cache.set(set.id, d);
      if (live) setData(d);
    }).catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [set?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return { data, error, refresh };
}
