import { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MessageCircle, X } from "lucide-react";

const AGENT = "countersign_bot";

export default function AgentHelp() {
  const [open, setOpen] = useState(false);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!open || !conversation?.id) return;
    const unsub = base44.agents.subscribeToConversation(
      conversation.id,
      (updated) => {
        if (updated?.messages) setMessages(updated.messages);
      },
    );
    return () => {
      if (typeof unsub === "function") unsub();
    };
  }, [open, conversation?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const ensureConversation = async () => {
    if (conversation) return conversation;
    const created = await base44.agents.createConversation({
      agent_name: AGENT,
    });
    setConversation(created);
    setMessages(created.messages || []);
    return created;
  };

  const send = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || busy) return;
    setBusy(true);
    setErr("");
    setDraft("");
    try {
      const conv = await ensureConversation();
      await base44.agents.addMessage(
        { id: conv.id, agent_name: AGENT },
        { role: "user", content: text },
      );
      const fresh = await base44.agents.getConversation(conv.id);
      setMessages(fresh?.messages || []);
    } catch (error) {
      setErr(String(error?.message || error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className="fixed bottom-5 right-5 z-40 shadow-lg focus-visible:ring-2 focus-visible:ring-[#c4a882]"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="agent-help-panel"
        aria-label={open ? "Close help agent" : "Open help agent"}
      >
        <MessageCircle className="h-4 w-4" aria-hidden />
        Ask bot
      </Button>

      {open && (
        <aside
          id="agent-help-panel"
          className="fixed bottom-20 right-5 z-40 flex h-[min(28rem,70vh)] w-[min(22rem,calc(100vw-2.5rem))] flex-col rounded-xl border border-[#252320] bg-[#141312] shadow-2xl"
          role="dialog"
          aria-label="Countersign help agent"
        >
          <div className="flex items-center justify-between border-b border-[#252320] px-3 py-2">
            <div>
              <p className="font-mono text-xs text-[#c4a882]">countersign_bot</p>
              <p className="text-[11px] text-[#888480]">Base44 agent · read-only Claim help</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              className="!px-2"
              onClick={() => setOpen(false)}
              aria-label="Close help panel"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex-1 space-y-2 overflow-y-auto px-3 py-2 text-sm">
            {messages.length === 0 && (
              <p className="text-[#888480]">
                Ask how gray claims work, who can countersign, or when pending expires.
              </p>
            )}
            {messages.map((m) => (
              <div
                key={m.id || `${m.role}-${m.created_date}-${m.content?.slice(0, 12)}`}
                className={`rounded-lg px-2.5 py-2 ${
                  m.role === "user"
                    ? "ml-6 bg-[#252320] text-[#f0ede6]"
                    : "mr-6 bg-[#1a1917] text-[#c4a882]"
                }`}
              >
                <p className="mb-0.5 font-mono text-[0.65rem] uppercase tracking-wide text-[#5c5854]">
                  {m.role === "user" ? "you" : "bot"}
                </p>
                <p className="whitespace-pre-wrap">{m.content}</p>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
          {err && (
            <p className="px-3 text-xs text-red-300" role="alert">
              {err}
            </p>
          )}
          <form onSubmit={send} className="flex gap-2 border-t border-[#252320] p-2">
            <label htmlFor="agent-draft" className="sr-only">
              Message to help agent
            </label>
            <Input
              id="agent-draft"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="How does countersign work?"
              disabled={busy}
              className="flex-1"
            />
            <Button type="submit" disabled={busy || !draft.trim()}>
              {busy ? "…" : "Send"}
            </Button>
          </form>
        </aside>
      )}
    </>
  );
}
