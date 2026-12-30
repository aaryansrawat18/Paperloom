// Typed client for the Paperloom FastAPI backend (see src/paperloom/api/routes).
// Every workspace call carries that workspace's bearer token; the server never
// takes a workspace ID from the client.

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface Workspace {
  id: string;
  name: string;
  created_at: string;
}
export interface NewWorkspace extends Workspace {
  access_token: string;
}
export interface WorkspaceDetails extends Workspace {
  suggested_questions: string[];
}
export interface Source {
  id: string;
  filename: string;
  source_type: string;
  created_at: string;
}
export interface QuizQuestion {
  question: string;
  options: string[];
  correct_answer: string;
  explanation: string;
  source_ids: string[];
}
export interface Artifact<T> {
  id: string;
  title: string;
  created_at: string;
  content: T;
}
export type QuizContent = { title: string; questions: QuizQuestion[] };
export type MindMapContent = { mermaid: string };
export interface SourceReference {
  source_id: string;
  filename: string;
  chunk_id: string;
  text: string;
  start_time?: number | null;
  end_time?: number | null;
}
export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources: SourceReference[];
  created_at: string;
}
export type Difficulty = "beginner" | "intermediate" | "advanced";
export type Outcome = { artifact_id?: string; error?: string };

function describe(detail: unknown, fallback: string): string {
  if (typeof detail === "string") return detail;
  // FastAPI validation errors arrive as a list of {msg, loc}.
  if (Array.isArray(detail)) {
    return detail.map((d) => (d && typeof d === "object" && "msg" in d ? String(d.msg) : String(d))).join("; ");
  }
  return fallback;
}

async function call<T>(
  path: string,
  opts: { token?: string; method?: string; json?: unknown; form?: FormData; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let body: BodyInit | undefined;
  if (opts.form) body = opts.form;
  else if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  }
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method: opts.method ?? "GET", headers, body, signal: opts.signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "Can't reach the Paperloom server. Is it running on port 8000?");
  }
  if (!res.ok) {
    let detail: unknown = null;
    try {
      detail = (await res.json()).detail;
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, describe(detail, `Request failed (${res.status})`));
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => call<{ status: string }>("/health"),
  createWorkspace: (name: string) => call<NewWorkspace>("/workspaces", { method: "POST", json: { name } }),
  getWorkspace: (token: string) => call<WorkspaceDetails>("/workspaces/current", { token }),
  renameWorkspace: (token: string, name: string) =>
    call<Workspace>("/workspaces/current", { token, method: "PATCH", json: { name } }),

  listSources: (token: string) => call<Source[]>("/sources", { token }),
  uploadSource: (token: string, file: File | Blob, filename: string) => {
    const form = new FormData();
    form.append("file", file, filename);
    return call<Source>("/sources/upload", { token, method: "POST", form });
  },
  addUrl: (token: string, url: string) => call<Source>("/sources/url", { token, method: "POST", json: { url } }),

  generate: (token: string, types: ("quiz" | "mind_map")[], difficulty: Difficulty, count: number) =>
    call<{ results: Record<string, Outcome> }>("/generate", {
      token,
      method: "POST",
      json: { artifact_types: types, difficulty, question_count: count },
    }),
  getQuiz: (token: string) => call<Artifact<QuizContent>>("/quiz", { token }),
  getMindMap: (token: string) => call<Artifact<MindMapContent>>("/mind-map", { token }),

  ask: (token: string, question: string) =>
    call<{ answer: string; sources: SourceReference[] }>("/chat", { token, method: "POST", json: { question } }),
  history: (token: string) => call<{ messages: ChatMessage[] }>("/chat/history", { token }),
};

export const ACCEPTED_FILES = [".pdf", ".docx", ".pptx", ".txt", ".md", ".markdown", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".wav", ".mp3", ".flac", ".m4a", ".ogg", ".webm", ".aac"];
