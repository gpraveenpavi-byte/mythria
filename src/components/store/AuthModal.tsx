"use client";

import React, { useState } from "react";
import { Lock, ShieldCheck, X } from "lucide-react";
import { useStore } from "@/components/providers/StoreProvider";
import { LaunchingSoonBanner } from "@/components/store/LaunchingSoonBanner";

export function AuthModal() {
  const { isAuthOpen, setIsAuthOpen, refreshUser, refreshCart } = useStore();
  const [mode, setMode] = useState<"otp" | "recovery">("otp");
  const [step, setStep] = useState<"phone" | "verify">("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [name, setName] = useState("");
  const [recoveryEmail, setRecoveryEmail] = useState("");
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isAuthOpen) return null;

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const res = await fetch("/api/auth/otp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, purpose: "LOGIN" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to send OTP");
      } else {
        setStep("verify");
        setDevOtpHint(data.devOtp || null);
        setStatusMsg(`6-digit OTP sent to ${data.phone}`);
      }
    } catch {
      setErrorMsg("Network error. Please retry.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, otp, name: name || undefined }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Verification failed");
      } else {
        await Promise.all([refreshUser(), refreshCart()]);
        setIsAuthOpen(false);
        setStep("phone");
        setOtp("");
      }
    } catch {
      setErrorMsg("Verification failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/auth/recover", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: recoveryEmail }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || "Recovery failed");
      else setStatusMsg(data.message);
    } catch {
      setErrorMsg("Network error.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setIsAuthOpen(false)} />
      <div className="relative z-10 w-full max-w-md rounded-lg border border-mythria-stone bg-mythria-ivory p-7 shadow-2xl">
        <button
          type="button"
          onClick={() => setIsAuthOpen(false)}
          className="absolute right-4 top-4 rounded-full p-1.5 hover:bg-mythria-sand"
          aria-label="Close sign-in"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-6 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.26em] text-mythria-gold">
            MYTHRIA PRIVÉ
          </p>
          <h2 className="mt-1 font-editorial text-3xl font-medium text-mythria-obsidian">
            {mode === "otp" ? "Sign In or Join" : "Account Recovery"}
          </h2>
          <p className="mt-1 text-xs text-mythria-muted">
            Quick, secure sign-in with Google for saved addresses, wishlist &amp; order tracking
          </p>
        </div>

        <LaunchingSoonBanner variant="modal" />

        {errorMsg && (
          <div className="mb-4 rounded border border-mythria-terracotta/40 bg-mythria-terracotta/10 px-3 py-2 text-xs text-mythria-terracotta">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="mb-4 rounded border border-mythria-sage/40 bg-mythria-sage/10 px-3 py-2 text-xs text-mythria-sage">
            {statusMsg}
            {devOtpHint && (
              <span className="mt-1 block font-semibold">
                Dev Mode OTP: {devOtpHint}
              </span>
            )}
          </div>
        )}

        {mode === "otp" ? (
          <div className="space-y-4">
            <a
              href="/api/auth/google"
              className="flex w-full items-center justify-center gap-2.5 rounded bg-mythria-obsidian py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-white transition hover:bg-mythria-charcoal"
            >
              <ShieldCheck className="h-4 w-4 text-mythria-gold-light" />
              Continue with Google
            </a>

            <p className="text-center text-[11px] leading-relaxed text-mythria-muted">
              Mobile OTP login is temporarily paused while we finish launching. Please sign in with your Google account — it takes one tap!
            </p>

            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => {
                  setMode("recovery");
                  setErrorMsg(null);
                  setStatusMsg(null);
                }}
                className="text-xs text-mythria-muted underline hover:text-mythria-obsidian"
              >
                Need help accessing your account?
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleRecovery} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-mythria-charcoal">
                Registered Email Address
              </label>
              <input
                type="email"
                required
                value={recoveryEmail}
                onChange={(e) => setRecoveryEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded border border-mythria-stone bg-white px-3.5 py-2.5 text-sm focus:border-mythria-gold focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded bg-mythria-obsidian py-3 text-xs font-semibold uppercase tracking-[0.18em] text-white"
            >
              {loading ? "Sending..." : "Send Recovery Code"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("otp");
                setErrorMsg(null);
                setStatusMsg(null);
              }}
              className="w-full text-center text-xs text-mythria-muted underline"
            >
              Back to Mobile OTP Sign In
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
