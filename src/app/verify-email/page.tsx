"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabase";
import Link from "next/link";

function VerifyEmailInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") || "";

  const [email, setEmail] = useState(emailParam);
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Automatically check if Supabase session is established from email link
  useEffect(() => {
    const handleAuthChange = async () => {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        // User confirmed via email link! Sync session to API Harbor
        await fetch("/api/auth/supabase-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: data.session.user.email,
            supabaseUserId: data.session.user.id,
          }),
        });
        router.push("/");
        router.refresh();
      }
    };
    handleAuthChange();

    const { data: listener } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (session?.user && (event === "SIGNED_IN" || event === "USER_UPDATED")) {
        await fetch("/api/auth/supabase-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: session.user.email,
            supabaseUserId: session.user.id,
          }),
        });
        router.push("/");
        router.refresh();
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [router]);

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token.trim()) return;
    setError(null);
    setLoading(true);

    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: token.trim(),
        type: "signup",
      });

      if (verifyError) {
        // Try 'email' type as fallback
        const { data: retryData, error: retryError } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: token.trim(),
          type: "email",
        });
        if (retryError) throw retryError;
        if (retryData.user) {
          await fetch("/api/auth/supabase-sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: retryData.user.email, supabaseUserId: retryData.user.id }),
          });
          router.push("/");
          router.refresh();
          return;
        }
      }

      if (data.user) {
        await fetch("/api/auth/supabase-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: data.user.email, supabaseUserId: data.user.id }),
        });
        router.push("/");
        router.refresh();
      }
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Verification failed. Please check the code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email) {
      setError("Please enter your email address to resend confirmation.");
      return;
    }
    setError(null);
    setResending(true);
    try {
      const { error: resendError } = await supabase.auth.resend({
        type: "signup",
        email: email.trim(),
      });
      if (resendError) throw resendError;
      setMessage("A new verification email has been sent. Please check your inbox!");
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Failed to resend verification email.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-harbor)" }}>
      <div style={{ width: "100%", maxWidth: 420, padding: 32, background: "var(--bg-surface)", border: "1px solid var(--border-dim)", borderRadius: 8 }}>
        <div style={{ marginBottom: 24, textAlign: "center" }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>✉️</div>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: "var(--primary-bright)", marginBottom: 6 }}>
            Check Your Email
          </h1>
          <p style={{ color: "var(--primary)", fontSize: 13, lineHeight: 1.5 }}>
            We sent a verification link &amp; confirmation code to{" "}
            <strong style={{ color: "var(--secondary)" }}>{email || "your email address"}</strong>.
          </p>
        </div>

        {error && (
          <div role="alert" style={{ background: "rgba(255, 92, 92, 0.15)", border: "1px solid rgba(255, 92, 92, 0.4)", color: "#ff8080", padding: "8px 12px", borderRadius: 4, marginBottom: 16, fontSize: 13 }}>
            {error}
          </div>
        )}

        {message && (
          <div style={{ background: "rgba(212, 255, 36, 0.15)", border: "1px solid rgba(212, 255, 36, 0.4)", color: "var(--secondary)", padding: "8px 12px", borderRadius: 4, marginBottom: 16, fontSize: 13 }}>
            {message}
          </div>
        )}

        <form onSubmit={handleVerifyOtp} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {!emailParam && (
            <div>
              <label htmlFor="verify-email-input" style={{ display: "block", marginBottom: 6, fontSize: 12, fontWeight: 500, color: "var(--primary)" }}>
                Email address
              </label>
              <input
                id="verify-email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                style={{ width: "100%" }}
              />
            </div>
          )}

          <div>
            <label htmlFor="verify-code-input" style={{ display: "block", marginBottom: 6, fontSize: 12, fontWeight: 500, color: "var(--primary)" }}>
              6-Digit Confirmation Code
            </label>
            <input
              id="verify-code-input"
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="123456"
              maxLength={12}
              style={{ width: "100%", letterSpacing: 3, textAlign: "center", fontSize: 16, fontFamily: "var(--font-mono)" }}
            />
          </div>

          <button type="submit" disabled={loading || !token.trim()} className="btn-primary" style={{ width: "100%", padding: "8px 0" }}>
            {loading ? "Verifying..." : "Confirm Email & Proceed"}
          </button>
        </form>

        <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--border-dim)", display: "flex", flexDirection: "column", gap: 10, textAlign: "center", fontSize: 12 }}>
          <button
            onClick={handleResend}
            disabled={resending}
            className="btn-secondary"
            style={{ width: "100%", justifyContent: "center" }}
          >
            {resending ? "Sending..." : "Resend Verification Email"}
          </button>

          <Link href="/login" style={{ color: "var(--primary)", textDecoration: "none" }}>
            Back to Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-harbor)", color: "var(--primary)" }}>Loading...</div>}>
      <VerifyEmailInner />
    </Suspense>
  );
}
