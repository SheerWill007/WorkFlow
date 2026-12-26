"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { toast } from "sonner";
import { ArrowUp, Loader2, MessageSquarePlus, Search, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageError, PageLoading } from "@/components/PageState";
import { formatDate } from "@/lib/format";
import { useFetch } from "@/lib/use-fetch";

const SUGGESTIONS = {
  TEAM_MEMBER: ["What's overdue for me?", "How many hours did I log this month?", "Which of my tasks are blocked?"],
  PROJECT_MANAGER: ["How is Website Relaunch doing?", "Which tasks are overdue across my projects?", "Who logged the most hours this month?"],
  SALES: ["Which sales orders are waiting for approval?", "Which customers owe us money?", "What did we confirm this month?"],
  FINANCE: ["Which invoices are overdue?", "What do we owe vendors this month?", "Which project has the best margin?"],
  ADMIN: ["Give me an overview of the business", "Which invoices are overdue?", "What needs approval right now?"],
};

/** Read our server-sent events from a fetch() response. */
async function* readEvents(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut;
    while ((cut = buffer.indexOf("\n\n")) !== -1) {
      const chunk = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const line = chunk.split("\n").find((l) => l.startsWith("data: "));
      if (line) yield JSON.parse(line.slice(6));
    }
  }
}

const markdown = {
  table: (props) => (
    <div className="my-3 overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-sm" {...props} />
    </div>
  ),
  thead: (props) => <thead className="bg-muted/60 text-left font-mono text-[11px] uppercase tracking-[0.06em] text-muted-foreground" {...props} />,
  th: (props) => <th className="px-3 py-2 font-medium" {...props} />,
  td: (props) => <td className="border-t border-border px-3 py-2 align-top" {...props} />,
  ul: (props) => <ul className="my-2 list-disc space-y-1 pl-5" {...props} />,
  ol: (props) => <ol className="my-2 list-decimal space-y-1 pl-5" {...props} />,
  p: (props) => <p className="my-2 first:mt-0 last:mb-0" {...props} />,
  strong: (props) => <strong className="font-semibold text-foreground" {...props} />,
  a: (props) => <a className="text-brand underline" target="_blank" rel="noopener noreferrer" {...props} />,
  code: (props) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]" {...props} />,
};

export default function AssistantPage() {
  const { data: session } = useSession();
  const role = session?.user?.role ?? "TEAM_MEMBER";
  const list = useFetch("/api/assistant");
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loadingConversation, setLoadingConversation] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [activity, setActivity] = useState(null);
  const scroller = useRef(null);

  // Keep the newest message in view while the answer streams in.
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [messages, activity]);

  if (list.error) return <PageError message={list.error} />;
  if (!list.data) return <PageLoading label="Loading the assistant" />;
  const { configured, conversations } = list.data;

  const openConversation = async (id) => {
    if (busy) return;
    setActiveId(id);
    setMessages([]);
    setLoadingConversation(true);
    try {
      const res = await fetch(`/api/assistant/${id}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setMessages(data.messages);
    } catch (err) {
      toast.error(err.message || "Couldn't open that conversation");
    } finally {
      setLoadingConversation(false);
    }
  };

  const newChat = () => {
    if (busy) return;
    setActiveId(null);
    setMessages([]);
  };

  const remove = async (id) => {
    if (!confirm("Delete this conversation? Its messages are deleted too.")) return;
    const res = await fetch(`/api/assistant/${id}`, { method: "DELETE" });
    const data = await res.json();
    if (!res.ok) return toast.error(data.error);
    if (id === activeId) newChat();
    list.reload();
  };

  const ask = async (text) => {
    const question = text.trim();
    if (!question || busy) return;
    setInput("");
    setBusy(true);
    setActivity("Thinking");
    setMessages((m) => [...m, { id: `u-${Date.now()}`, role: "user", text: question }, { id: `a-${Date.now()}`, role: "assistant", text: "", streaming: true }]);

    const appendToAnswer = (fn) =>
      setMessages((m) => {
        const copy = [...m];
        const last = copy[copy.length - 1];
        copy[copy.length - 1] = fn({ ...last });
        return copy;
      });

    try {
      const res = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: question, conversationId: activeId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "The assistant couldn't answer");
      }
      for await (const ev of readEvents(res)) {
        if (ev.type === "conversation") {
          setActiveId(ev.id);
          list.reload();
        } else if (ev.type === "text") {
          setActivity(null);
          appendToAnswer((a) => ({ ...a, text: a.text + ev.delta }));
        } else if (ev.type === "break") {
          appendToAnswer((a) => ({ ...a, text: a.text && !a.text.endsWith("\n\n") ? `${a.text}\n\n` : a.text }));
        } else if (ev.type === "tool") {
          setActivity(ev.label);
        } else if (ev.type === "error") {
          appendToAnswer((a) => ({ ...a, error: ev.message }));
        }
      }
    } catch (err) {
      appendToAnswer((a) => ({ ...a, error: err.message }));
    } finally {
      appendToAnswer((a) => ({ ...a, text: a.text.trimEnd(), streaming: false }));
      setActivity(null);
      setBusy(false);
    }
  };

  if (!configured) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <Sparkles className="mx-auto mb-4 h-10 w-10 text-brand" />
        <h1 className="of-display text-4xl">The assistant isn&apos;t switched on yet</h1>
        <p className="mt-2 text-muted-foreground">
          {role === "ADMIN"
            ? "Sign in to Anthropic with `ant auth login` (or add ANTHROPIC_API_KEY to .env), then run `npm run assistant:setup` and restart the app."
            : "Ask an admin to finish setting it up."}
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto grid max-w-[1440px] gap-4 px-4 pb-6 sm:px-6 lg:grid-cols-[260px_1fr]">
      {/* Conversations */}
      <aside className="hidden lg:block">
        <Button className="mb-3 w-full" variant="outline" onClick={newChat} disabled={busy}>
          <MessageSquarePlus className="mr-2 h-4 w-4" /> New chat
        </Button>
        <nav aria-label="Conversations" className="max-h-[calc(100vh-11rem)] space-y-1 overflow-y-auto">
          {conversations.length === 0 && <p className="px-2 text-sm text-muted-foreground">No conversations yet.</p>}
          {conversations.map((c) => (
            <div
              key={c.id}
              className={`group flex items-center gap-1 rounded-lg pr-1 ${c.id === activeId ? "bg-accent" : "hover:bg-accent/60"}`}
            >
              <button
                onClick={() => openConversation(c.id)}
                aria-current={c.id === activeId ? "true" : undefined}
                className="min-w-0 flex-1 px-3 py-2 text-left"
              >
                <span className="block truncate text-sm">{c.title}</span>
                <span className="block text-xs text-muted-foreground">{formatDate(c.updatedAt)}</span>
              </button>
              <button
                onClick={() => remove(c.id)}
                aria-label={`Delete conversation ${c.title}`}
                className="rounded-md p-1.5 text-muted-foreground opacity-0 hover:text-destructive focus-visible:opacity-100 group-hover:opacity-100"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </nav>
      </aside>

      {/* Chat */}
      <section className="of-panel flex h-[calc(100vh-8.5rem)] min-h-[480px] flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-brand" />
            <h1 className="text-sm font-medium">Assistant</h1>
            <span className="hidden text-xs text-muted-foreground sm:inline">· reads your OneFlow data, can&apos;t change it</span>
          </div>
          <Button size="sm" variant="ghost" className="lg:hidden" onClick={newChat} disabled={busy}>
            <MessageSquarePlus className="mr-1 h-4 w-4" /> New
          </Button>
        </div>

        <div ref={scroller} className="flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-8" aria-live="polite">
          {loadingConversation && <PageLoading label="Opening conversation" />}

          {!loadingConversation && messages.length === 0 && (
            <div className="mx-auto max-w-xl pt-8 text-center">
              <h2 className="font-display text-2xl font-medium tracking-tight">
                Ask about your <span className="text-ghost">projects and money.</span>
              </h2>
              <p className="mt-2 text-sm text-muted-foreground">Answers come from OneFlow, limited to what your role can see.</p>
              <div className="mt-6 flex flex-col gap-2">
                {(SUGGESTIONS[role] ?? SUGGESTIONS.TEAM_MEMBER).map((s) => (
                  <button
                    key={s}
                    onClick={() => ask(s)}
                    className="flex items-center gap-2 rounded-xl border border-border px-4 py-3 text-left text-sm text-muted-foreground transition-colors hover:border-[var(--line-hi)] hover:text-foreground"
                  >
                    <Search className="h-4 w-4 shrink-0" /> {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) =>
            m.role === "user" ? (
              <div key={m.id} className="flex justify-end">
                <p className="max-w-[85%] whitespace-pre-wrap rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-sm">{m.text}</p>
              </div>
            ) : (
              <div key={m.id} className="max-w-[92%] text-sm leading-relaxed text-foreground/90">
                {m.text && (
                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdown}>
                    {m.text}
                  </ReactMarkdown>
                )}
                {m.streaming && activity && (
                  <p className="flex items-center gap-2 text-muted-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> {activity}…
                  </p>
                )}
                {m.error && (
                  <p role="alert" className="mt-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-destructive">
                    {m.error}
                  </p>
                )}
              </div>
            )
          )}
        </div>

        <form
          className="border-t border-border p-3"
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
        >
          <div className="flex items-end gap-2 rounded-xl border border-input bg-background px-3 py-2 focus-within:border-[var(--brand)]">
            <label htmlFor="assistant-input" className="sr-only">
              Ask the assistant
            </label>
            <textarea
              id="assistant-input"
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  ask(input);
                }
              }}
              placeholder="Ask about tasks, hours, invoices, bills…"
              className="max-h-40 min-h-[24px] flex-1 resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
            <Button type="submit" size="icon" className="h-8 w-8 shrink-0" disabled={busy || !input.trim()} aria-label="Send">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowUp className="h-4 w-4" />}
            </Button>
          </div>
          <p className="mt-1.5 px-1 text-[11px] text-muted-foreground">Enter to send · Shift+Enter for a new line · Answers can be wrong; check important numbers.</p>
        </form>
      </section>
    </div>
  );
}
