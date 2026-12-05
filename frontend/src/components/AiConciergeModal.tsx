import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Bot, Send, Sparkles, X } from "lucide-react";
import { apiRequest } from "../api/client";
import type { UserRole } from "../types";

interface Message {
  role: "user" | "assistant";
  content: string;
  engineLabel?: string;
  highlights?: string[];
}

const SUGGESTIONS_BY_ROLE: Record<UserRole, string[]> = {
  customer: [
    "Which EV-friendly hub near CyberHub has the best availability?",
    "Show me the cheapest Metro Park & Ride options right now",
    "Where should I park for an Airport Terminal 3 trip?",
  ],
  operator: [
    "Where can dynamic pricing unlock the highest daily revenue?",
    "Which facilities face peak surge congestion today?",
    "Summarize pricing opportunities across our NCR hubs",
  ],
  admin: [
    "Which A/B experiment delivered the strongest conversion lift?",
    "How does dynamic pricing impact RevPAS vs cancellations?",
    "Summarize key retention & funnel takeaways",
  ],
};

function renderInlineMarkdown(text: string): React.ReactNode[] {
  // Parse **bold**, *italic*, `code`, and _italic_ cleanly without raw tokens
  const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|_[^_]+_)/g;
  const parts = text.split(regex);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={idx} className="font-bold text-slate-900">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono-num text-[11px] font-semibold"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (
      (part.startsWith("*") && part.endsWith("*")) ||
      (part.startsWith("_") && part.endsWith("_"))
    ) {
      return (
        <em key={idx} className="italic text-slate-600">
          {part.slice(1, -1)}
        </em>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

const FormattedMarkdown: React.FC<{ content: string }> = ({ content }) => {
  const lines = content.split("\n");
  return (
    <div className="space-y-1.5">
      {lines.map((rawLine, idx) => {
        const line = rawLine.trim();
        if (!line) return <div key={idx} className="h-1" />;
        if (line.startsWith("### ")) {
          return (
            <h4 key={idx} className="font-display font-bold text-slate-900 text-[13px] pt-0.5">
              {line.slice(4)}
            </h4>
          );
        }
        if (line.startsWith("- ")) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
              <span className="text-slate-700 leading-relaxed">
                {renderInlineMarkdown(line.slice(2))}
              </span>
            </div>
          );
        }
        return (
          <p key={idx} className="text-slate-700 leading-relaxed">
            {renderInlineMarkdown(line)}
          </p>
        );
      })}
    </div>
  );
};

export const AiConciergeModal: React.FC<{
  roleContext: UserRole;
  onClose: () => void;
}> = ({ roleContext, onClose }) => {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        roleContext === "customer"
          ? "Hi! I'm **ParkIQ AI**. Ask me for the best nearby EV hubs, cheapest hourly decks, or forecasted availability before you drive."
          : roleContext === "operator"
          ? "Hi! I'm **ParkIQ Revenue AI**. Ask me about dynamic pricing recommendations, peak congestion windows, or utilization improvements."
          : "Hi! I'm **ParkIQ Product Intelligence AI**. Ask me about funnel performance, retention cohorts, or our A/B experimentation outcomes.",
      engineLabel: "Ready · PostgreSQL Grounded",
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);

  const sendPrompt = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;
    setMessages((prev) => [...prev, { role: "user", content: clean }]);
    setInput("");
    setLoading(true);
    try {
      const res = await apiRequest<{
        answer: string;
        engine: { label: string };
        grounded_highlights: string[];
      }>("/api/ai/assistant", {
        method: "POST",
        body: JSON.stringify({ prompt: clean, role_context: roleContext }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.answer,
          engineLabel: res.engine.label,
          highlights: res.grounded_highlights,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Sorry, I couldn't reach the ParkIQ AI service right now. Please try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[9999] bg-slate-950/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[85vh] animate-fade-up">
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-blue-500 flex items-center justify-center text-slate-950">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold">ParkIQ AI Strategist</h3>
              <p className="text-[11px] text-slate-400">
                Explainable Demand & Pricing Intelligence ({roleContext} mode)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[90%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                  m.role === "user"
                    ? "bg-slate-900 text-white"
                    : "bg-white border border-slate-200 text-slate-800 shadow-xs"
                }`}
              >
                {m.role === "assistant" && (
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 mb-2">
                    <Bot className="w-3.5 h-3.5" />
                    <span>{m.engineLabel || "ParkIQ AI"}</span>
                  </div>
                )}
                {m.role === "assistant" ? (
                  <FormattedMarkdown content={m.content} />
                ) : (
                  <div>{m.content}</div>
                )}
                {m.highlights && m.highlights.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {m.highlights.map((h, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-semibold"
                      >
                        {h}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 text-xs text-slate-500 animate-pulse">
                Analyzing PostgreSQL demand curves & forecasts...
              </div>
            </div>
          )}
        </div>

        <div className="p-3.5 bg-white border-t border-slate-200 space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {SUGGESTIONS_BY_ROLE[roleContext].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => sendPrompt(s)}
                className="text-[11px] px-2.5 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors cursor-pointer text-left"
              >
                {s}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt(input);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask ParkIQ AI anything about parking, pricing, or demand..."
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" /> Ask
            </button>
          </form>
        </div>
      </div>
    </div>,
    document.body
  );
};
