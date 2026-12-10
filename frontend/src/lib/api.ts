"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// Workspace token
// The demo gives each browser its own isolated workspace. The token lives in
// localStorage; it is sent as a header on every request (never in a URL).
// ---------------------------------------------------------------------------

const TOKEN_KEY = "aigraveyard.workspace-token";
let pendingSession: Promise<string> | null = null;

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* storage unavailable: the session lasts for this page only */
  }
}

let memoryToken: string | null = null;

async function startSession(): Promise<string> {
  if (!pendingSession) {
    pendingSession = fetch("/api/demo/session", { method: "POST" })
      .then(async (r) => {
        if (!r.ok) throw new ApiError(r.status, await errorMessages(r));
        const body = await r.json();
        memoryToken = body.token;
        writeToken(body.token);
        return body.token as string;
      })
      .finally(() => {
        pendingSession = null;
      });
  }
  return pendingSession;
}

async function token(): Promise<string> {
  return readToken() ?? memoryToken ?? startSession();
}

// ---------------------------------------------------------------------------
// Errors: the API returns {"detail": [messages]} or FastAPI's validation list.
// ---------------------------------------------------------------------------

export class ApiError extends Error {
  constructor(public status: number, public messages: string[]) {
    super(messages.join(" "));
  }
}

async function errorMessages(r: Response): Promise<string[]> {
  try {
    const body = await r.json();
    const d = body.detail;
    if (Array.isArray(d)) {
      return d.map((x: unknown) => {
        if (typeof x === "string") return x;
        const e = x as { loc?: (string | number)[]; msg?: string };
        const field = e.loc?.filter((p) => p !== "body").join(" › ");
        return field ? `${field}: ${e.msg}` : e.msg ?? "Invalid input.";
      });
    }
    if (typeof d === "string") return [d];
  } catch {
    /* not JSON */
  }
  if (r.status >= 500) return ["The server could not complete this request. Try again in a moment."];
  return [`Request failed (${r.status}).`];
}

export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", "X-Workspace-Token": await token(), ...(init.headers ?? {}) },
    });
  } catch {
    throw new ApiError(0, ["Cannot reach the AIgraveyard API. Check that the backend is running."]);
  }
  if (r.status === 401 && retry) {
    // Session expired or never existed: start a fresh demo workspace once.
    writeToken(null);
    memoryToken = null;
    await startSession();
    return api<T>(path, init, false);
  }
  if (!r.ok) throw new ApiError(r.status, await errorMessages(r));
  if (r.status === 204) return undefined as T;
  return r.json() as Promise<T>;
}

/** Download a file from an authenticated endpoint (PDF/CSV) and save it with the server's filename. */
export async function download(path: string): Promise<void> {
  const r = await fetch(path, { headers: { "X-Workspace-Token": await token() } });
  if (!r.ok) throw new ApiError(r.status, await errorMessages(r));
  const name = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "aigraveyard-export";
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const post = <T,>(path: string, body?: unknown) =>
  api<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
export const patch = <T,>(path: string, body: unknown) => api<T>(path, { method: "PATCH", body: JSON.stringify(body) });
export const put = <T,>(path: string, body: unknown) => api<T>(path, { method: "PUT", body: JSON.stringify(body) });
export const del = (path: string) => api<void>(path, { method: "DELETE" });

// ---------------------------------------------------------------------------
// Small data hook: loading / error / data, with reload.
// ---------------------------------------------------------------------------

export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(Boolean(path));
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!path) return;
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    try {
      const d = await api<T>(path);
      if (id === seq.current) setData(d);
    } catch (e) {
      if (id === seq.current) setError(e instanceof ApiError ? e : new ApiError(0, [String(e)]));
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, [path]);

  useEffect(() => {
    load();
    window.addEventListener(WORKSPACE_CHANGED, load);
    return () => window.removeEventListener(WORKSPACE_CHANGED, load);
  }, [load]);

  return { data, error, loading, reload: load, setData };
}

// Notify every mounted view that workspace data changed (e.g. after a demo reset).
export const WORKSPACE_CHANGED = "aigraveyard:workspace-changed";
export function announceWorkspaceChange() {
  window.dispatchEvent(new Event(WORKSPACE_CHANGED));
}
