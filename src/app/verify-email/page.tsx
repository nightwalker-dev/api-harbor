"use client";

import { useState, useEffect, Suspense, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";

interface CapturedEmail {
  id: string;
  to_email?: string;
  toEmail?: string;
  subject: string;
  body_text?: string;
  bodyText?: string;
  code: string;
  created_at?: string;
  createdAt?: string;
}

function VerifyEmailInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const emailParam = searchParams.get("email") || "";

  const [email, setEmail] = useState(emailParam);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [capturedEmails, setCapturedEmails] = useState<CapturedEmail[]>([]);

  const fetchInbox = useCallback(async () => {
    try {
      const q = email ? `?email=${encodeURIComponent(email)}` : "";
      let res = await fetch(`/api/dev/inbox${q}`);
      let data = await res.json();
      if (res.ok && data.data?.emails && data.data.emails.length > 0) {
        setCapturedEmails(data.data.emails);
      } else {
        // Fallback to all intercepted emails if specific filter returned empty
        res = await fetch("/api/dev/inbox");
        data = await res.json();
        if (res.ok && data.data?.emails) {
          setCapturedEmails(data.data.emails);
        }
      }
    } catch {
      // ignore
    }
  }, [email]);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      try {
        const q = email ? `?email=${encodeURIComponent(email)}` : "";
        let res = await fetch(`/api/dev/inbox${q}`);
        let data = await res.json();
        if (!ignore && res.ok && data.data?.emails && data.data.emails.length > 0) {
          setCapturedEmails(data.data.emails);
        } else if (!ignore) {
          // Fallback to all intercepted emails
          res = await fetch("/api/dev/inbox");
          data = await res.json();
          if (!ignore && res.ok && data.data?.emails) {
            setCapturedEmails(data.data.emails);
          }
        }
      } catch {
        // ignore
      }
    };
    load();
    const interval = setInterval(load, 3000);
    return () => {
      ignore = true;
      clearInterval(interval);
    };
  }, [email]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !email.trim()) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          code: code.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error?.message || "Verification failed");
      }

      // Success! User is verified and session cookie is set
      router.push("/");
      router.refresh();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Verification failed. Please check the code.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    setError(null);
    setResending(true);
    try {
      const res = await fetch("/api/auth/send-verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to resend code");

      setMessage("A fresh verification code has been dispatched to your email!");
      await fetchInbox();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Failed to send verification email.");
    } finally {
      setResending(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: "var(--bg-harbor)", padding: 20 }}>
      <div style={{ width: "100%", maxWidth: 460, background: "var(--bg-surface)", border: "1px solid var(--border-dim)", borderRadius: 8, padding: 32 }}>
        <div style={{ marginBottom: 24, textAlign: "center" }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>🔐</div>
          <h1 style={{ fontSize: 18, fontWeight: 700, color: "var(--primary-bright)", marginBottom: 6 }}>
            Verify Your Email Address
          </h1>
          <p style={{ color: "var(--primary)", fontSize: 13, lineHeight: 1.5 }}>
            Enter the 6-digit confirmation code dispatched to{" "}
            <strong style={{ color: "var(--secondary)" }}>{email || "your email"}</strong> to activate your workspace.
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

        <form onSubmit={handleVerify} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <label htmlFor="verify-email-input" style={{ display: "block", marginBottom: 6, fontSize: 12, fontWeight: 500, color: "var(--primary)" }}>
              Account Email
            </label>
            <input
              id="verify-email-input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="developer@example.com"
              style={{ width: "100%", fontSize: 13 }}
            />
          </div>

          <div>
            <label htmlFor="verify-code-input" style={{ display: "block", marginBottom: 6, fontSize: 12, fontWeight: 500, color: "var(--primary)" }}>
              6-Digit Verification Code
            </label>
            <input
              id="verify-code-input"
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="••••••"
              maxLength={10}
              required
              autoFocus
              style={{ width: "100%", letterSpacing: 4, textAlign: "center", fontSize: 20, fontFamily: "var(--font-mono)", fontWeight: 700 }}
            />
          </div>

          <button type="submit" disabled={loading || !code.trim() || !email.trim()} className="btn-primary" style={{ width: "100%", padding: "10px 0", fontSize: 13, justifyContent: "center" }}>
            {loading ? "Verifying code..." : "Verify Code & Enter Harbor"}
          </button>
        </form>

        <div style={{ marginTop: 20, display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12, borderTop: "1px solid var(--border-dim)", paddingTop: 14 }}>
          <button
            onClick={handleResend}
            disabled={resending}
            style={{ color: "var(--secondary)", textDecoration: "underline", fontSize: 12, padding: 0 }}
          >
            {resending ? "Sending..." : "Resend Code"}
          </button>

          <Link href="/login" style={{ color: "var(--primary)", textDecoration: "none" }}>
            Back to Sign in
          </Link>
        </div>
      </div>

      {/* Captured Mail Service Inspector (Live In-App Mailbox) */}
      <div style={{ width: "100%", maxWidth: 460, marginTop: 20, background: "var(--bg-subtle)", border: "1px solid var(--border-dim)", borderRadius: 8, padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span>📬</span>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--primary-bright)" }}>
              Live Captured Mail Inbox ({capturedEmails.length})
            </span>
          </div>
          <span style={{ fontSize: 10, color: "var(--secondary)", background: "rgba(212, 255, 36, 0.1)", padding: "2px 6px", borderRadius: 4 }}>
            Active
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, maxHeight: 180, overflowY: "auto" }}>
          {capturedEmails.map((item) => {
            const recipient = item.toEmail || item.to_email || "";
            return (
              <div
                key={item.id}
                style={{
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border-dim)",
                  borderRadius: 4,
                  padding: "8px 12px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontSize: 11, color: "var(--primary)" }}>To: {recipient}</div>
                  <div style={{ fontSize: 12, color: "var(--primary-bright)", fontWeight: 500, marginTop: 2 }}>
                    {item.subject}
                  </div>
                </div>

                {item.code && (
                  <button
                    type="button"
                    onClick={() => {
                      setCode(item.code);
                      if (recipient) setEmail(recipient);
                    }}
                    className="btn-secondary"
                    style={{ fontSize: 11, padding: "4px 8px", color: "var(--secondary)", borderColor: "var(--secondary)" }}
                    title="Click to fill this code automatically"
                  >
                    Quick Fill: <strong>{item.code}</strong>
                  </button>
                )}
              </div>
            );
          })}

          {capturedEmails.length === 0 && (
            <div style={{ fontSize: 11, color: "var(--primary)", textAlign: "center", padding: 12 }}>
              Click <strong>&quot;Resend Code&quot;</strong> above to generate and capture a verification email.
            </div>
          )}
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
