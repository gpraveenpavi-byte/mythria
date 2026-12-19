"use client";

import React, { useState } from "react";
import Link from "next/link";
import { MessageSquare, Send, Sparkles, X } from "lucide-react";

interface ChatProductCard {
  name: string;
  slug: string;
  priceFormatted: string;
  imageUrl: string | null;
  sizes: string[];
}

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  products?: ChatProductCard[];
}

interface ConciergeChatProps {
  storeName?: string;
  enabled?: boolean;
  title?: string;
  subtitle?: string;
  buttonLabel?: string;
  welcomeMessage?: string;
}

const STARTER_PROMPTS = [
  "Show sizes in XXL",
  "Active coupon codes?",
  "Delivery to 600001",
  "Return & exchange policy",
];

export function ConciergeChat({
  storeName = "MYTHRIA",
  enabled = true,
  title,
  subtitle = "Instant Styling, Sizing & Order Help",
  buttonLabel = "Ask Help",
  welcomeMessage = "Namaste! Ask me about outfits, XXL sizing, active promo codes, PIN code delivery dates, or order tracking.",
}: ConciergeChatProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: "assistant", content: welcomeMessage },
  ]);

  if (!enabled) return null;

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const nextHistory = [...messages, { role: "user" as const, content: trimmed }];
    setMessages(nextHistory);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-8).map((m) => ({
            role: m.role,
            content: m.content,
          })),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.reply,
            products: data.products || [],
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: "assistant",
            content: data.error || "Sorry, I couldn't process that right now.",
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Connection interrupted. Please try again in a moment.",
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-40">
      {open ? (
        <div className="flex h-[490px] w-[350px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-mythria-stone bg-mythria-ivory shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between bg-mythria-obsidian px-4 py-3 text-mythria-ivory">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 text-mythria-gold-light" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em]">
                  {title || `${storeName} Support`}
                </p>
                <p className="text-[10px] text-mythria-stone/75">
                  {subtitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-full p-1 text-mythria-stone hover:bg-white/10"
              aria-label="Close support chat"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[85%] rounded-lg px-3.5 py-2.5 leading-relaxed ${
                    m.role === "user"
                      ? "bg-mythria-obsidian text-white"
                      : "border border-mythria-stone bg-white text-mythria-obsidian"
                  }`}
                >
                  {m.content}
                </div>

                {m.products && m.products.length > 0 && (
                  <div className="mt-2 w-[88%] space-y-2">
                    {m.products.map((p) => (
                      <Link
                        key={p.slug}
                        href={`/product/${p.slug}`}
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-2.5 rounded-md border border-mythria-stone bg-white p-2 transition hover:border-mythria-gold"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.imageUrl || "/images/placeholders/prod-kurta-1.svg"}
                          alt={p.name}
                          className="h-12 w-9 rounded object-cover bg-mythria-sand"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-mythria-obsidian">
                            {p.name}
                          </p>
                          <p className="text-[11px] font-bold text-mythria-gold">
                            {p.priceFormatted}
                          </p>
                          {p.sizes.length > 0 && (
                            <p className="truncate text-[10px] text-mythria-muted">
                              Sizes: {p.sizes.join(", ")}
                            </p>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div className="text-[11px] italic text-mythria-muted">
                Checking products...
              </div>
            )}
          </div>

          {/* Starter Chips */}
          {messages.length <= 2 && (
            <div className="flex flex-wrap gap-1.5 border-t border-mythria-stone/70 bg-white/70 px-3 py-2">
              {STARTER_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendMessage(q)}
                  className="rounded-full border border-mythria-stone bg-white px-2.5 py-1 text-[10px] font-medium text-mythria-charcoal hover:border-mythria-gold"
                >
                  {q}
                </button>
              ))}
            </div>
          )}

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex items-center gap-2 border-t border-mythria-stone bg-white p-3"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about sizes, PIN delivery, orders..."
              className="flex-1 rounded-full border border-mythria-stone bg-mythria-ivory px-3.5 py-2 text-xs focus:border-mythria-gold focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="rounded-full bg-mythria-obsidian p-2 text-white hover:bg-mythria-charcoal disabled:opacity-40"
              aria-label="Send message"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 rounded-full bg-mythria-obsidian px-4 py-3 text-xs font-semibold tracking-wider text-mythria-ivory shadow-2xl transition hover:scale-105 hover:bg-mythria-charcoal"
          aria-label="Open MYTHRIA Support Chat"
        >
          <MessageSquare className="h-4 w-4 text-mythria-gold-light" />
          <span>{buttonLabel}</span>
        </button>
      )}
    </div>
  );
}
