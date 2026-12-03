"use client";

import { Loader2, MessageCircleQuestion, Send, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { SUGGESTED_QUESTIONS, type AskContext, type ChatTurn } from "@/lib/ask";
import { startAiUse } from "@/lib/billing/client";
import { MAX_CALLS_PER_USE } from "@/lib/billing/config";
import type { AiMode } from "@/lib/types";
import { useAccount } from "../AccountProvider";
import { Badge, input, Panel } from "./primitives";

type Msg = ChatTurn & { mode?: AiMode };

/** Chat with Claude about your own spending. One AI statement covers a chat of up to 6 questions. */
export function AskMoneytwin({ context }: { context: AskContext }) {
  const acc = useAccount();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const session = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const post = async (question: string, history: ChatTurn[], sid: string | null) => {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (sid) headers.Authorization = `Bearer ${await acc.token()}`;
    const res = await fetch("/api/ask", {
      method: "POST",
      headers,
      body: JSON.stringify({ question, context, history, ...(sid ? { session: sid } : {}) }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Something went wrong");
    return (await res.json()) as { mode: AiMode; answer: string; sessionOk: boolean };
  };

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || busy) return;
    setQ("");
    setNote(null);
    const history: ChatTurn[] = msgs.map(({ role, text: t }) => ({ role, text: t }));
    setMsgs((m) => [...m, { role: "user", text: question }]);
    setBusy(true);
    try {
      if (!session.current) {
        const s = await startAiUse(acc);
        session.current = s.sessionId;
        if (s.notice) setNote(s.notice);
      }
      let out = await post(question, history, session.current);
      if (!out.sessionOk) {
        // This chat used up its questions: open a new AI use and ask again.
        const s = await startAiUse(acc);
        session.current = s.sessionId;
        if (s.notice) setNote(s.notice);
        if (s.sessionId) out = await post(question, history, s.sessionId);
      }
      setMsgs((m) => [...m, { role: "assistant", text: out.answer, mode: out.mode }]);
      if (out.mode === "demo" && acc.billing && acc.ai && !acc.account) setNote("Sign in with Google to get answers from Claude (3 free).");
    } catch (err) {
      setMsgs((m) => [...m, { role: "assistant", text: (err as Error).message, mode: "demo" }]);
    } finally {
      setBusy(false);
      requestAnimationFrame(() => listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" }));
    }
  };

  return (
    <Panel
      testId="ask-moneytwin"
      title={
        <span className="flex items-center gap-2">
          <MessageCircleQuestion className="h-4 w-4 text-cyan-300" /> Ask Moneytwin
        </span>
      }
      subtitle={`Ask anything about your money. Only monthly totals are shared, never your statement. Each AI statement covers up to ${MAX_CALLS_PER_USE} questions.`}
      action={<Badge tone="violet"><Sparkles className="h-3 w-3" /> Claude</Badge>}
    >
      <div ref={listRef} className="max-h-80 space-y-3 overflow-y-auto pr-1" aria-live="polite">
        {msgs.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => void send(s)} className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-slate-200 transition hover:border-cyan-300/40 hover:bg-white/10">
                {s}
              </button>
            ))}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div
              data-testid={m.role === "assistant" ? "ask-answer" : undefined}
              className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-sm ${
                m.role === "user" ? "bg-gradient-to-r from-cyan-500/30 to-violet-500/30 text-white" : "border border-white/10 bg-black/30 text-slate-100"
              }`}
            >
              {m.text}
              {m.role === "assistant" && (
                <span className="mt-1 block text-[10px] uppercase tracking-wider text-slate-500">{m.mode === "claude" ? "Claude" : "Quick answer"}</span>
              )}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Thinking…
          </div>
        )}
      </div>
      {note && <p className="mt-2 text-xs text-amber-200">{note}</p>}
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(q);
        }}
      >
        <input
          className={input}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          maxLength={500}
          placeholder="e.g. How much did I spend on Swiggy in October?"
          aria-label="Ask a question about your money"
          data-testid="ask-input"
        />
        <button type="submit" disabled={busy || !q.trim()} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-r from-cyan-400 to-violet-500 text-white disabled:opacity-50" aria-label="Send">
          <Send className="h-4 w-4" />
        </button>
      </form>
    </Panel>
  );
}
