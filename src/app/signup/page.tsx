"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      // 1. Register through Supabase Cloud Auth with Email Verification
      const { data, error: supaError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: typeof window !== "undefined" ? `${window.location.origin}/verify-email` : undefined,
        },
      });

      if (supaError) {
        // Fallback to local auth if Supabase Auth policy restricts or fails
        const res = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const localData = await res.json();
        if (!res.ok) {
          throw new Error(localData.error?.message || supaError.message || "Registration failed");
        }
        router.push("/");
        router.refresh();
        return;
      }

      if (data.user) {
        // If email confirmation is required by Supabase
        if (!data.session) {
          router.push(`/verify-email?email=${encodeURIComponent(email.trim())}`);
          return;
        }

        // If email auto-confirmed, sync session to API Harbor backend
        await fetch("/api/auth/supabase-sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: data.user.email,
            supabaseUserId: data.user.id,
          }),
        });

        router.push("/");
        router.refresh();
      }
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Account creation failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "var(--bg-harbor)" }}>
      <div style={{ width: "100%", maxWidth: 380, padding: 32, background: "var(--bg-surface)", border: "1px solid var(--border-dim)", borderRadius: 8 }}>
        <div style={{ marginBottom: 24, textAlign: "center" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <span style={{ fontSize: 24 }}>⚓</span>
            <span style={{ fontSize: 18, fontWeight: 700, color: "var(--primary-bright)", letterSpacing: 0.5 }}>API HARBOR</span>
          </div>
          <p style={{ color: "var(--primary)", fontSize: 13 }}>Create your developer account</p>
          <div style={{ marginTop: 6, display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, color: "var(--secondary)", background: "rgba(212, 255, 36, 0.1)", padding: "2px 8px", borderRadius: 12 }}>
            <span>⚡</span> Supabase Auth &amp; Email Verification Enabled
          </div>
        </div>

        {error && (
          <div role="alert" style={{ background: "rgba(255, 92, 92, 0.15)", border: "1px solid rgba(255, 92, 92, 0.4)", color: "#ff8080", padding: "8px 12px", borderRadius: 4, marginBottom: 16, fontSize: 13 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div>
            <label htmlFor="email" style={{ display: "block", marginBottom: 6, fontSize: 12, fontWeight: 500, color: "var(--primary)" }}>
              Email address
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
              placeholder="developer@example.com"
              style={{ width: "100%" }}
            />
          </div>

          <div>
            <label htmlFor="password" style={{ display: "block", marginBottom: 6, fontSize: 12, fontWeight: 500, color: "var(--primary)" }}>
              Password (min 10 characters)
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={10}
              placeholder="••••••••••••"
              style={{ width: "100%" }}
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary" style={{ width: "100%", padding: "8px 0", marginTop: 8 }}>
            {loading ? "Creating account..." : "Sign up with Email Verification"}
          </button>
        </form>

        <div style={{ marginTop: 24, textAlign: "center", fontSize: 13, color: "var(--primary)" }}>
          Already have an account?{" "}
          <Link href="/login" style={{ color: "var(--secondary)", textDecoration: "none", fontWeight: 500 }}>
            Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
