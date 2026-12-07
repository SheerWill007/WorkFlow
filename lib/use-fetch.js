"use client";

import { useEffect, useState } from "react";

/**
 * Fetch JSON from one of our API routes.
 * Returns { data, error, loading, reload }. Pass null as the url to wait.
 * While reloading, the previous data stays on screen.
 */
export function useFetch(url) {
  const [state, setState] = useState({ data: null, error: null, loadedUrl: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    fetch(url)
      .then(async (res) => {
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
        return body;
      })
      .then((data) => {
        if (!cancelled) setState({ data, error: null, loadedUrl: url });
      })
      .catch((err) => {
        if (!cancelled) setState((s) => ({ ...s, error: err.message, loadedUrl: url }));
      });
    return () => {
      cancelled = true;
    };
  }, [url, version]);

  return {
    data: state.data,
    error: state.error,
    loading: Boolean(url) && state.loadedUrl !== url,
    reload: () => setVersion((v) => v + 1),
  };
}

/** Send JSON and throw a readable error when the API says no. */
export async function sendJson(url, method, body) {
  const res = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
