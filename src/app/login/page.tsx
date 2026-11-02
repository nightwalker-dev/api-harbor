"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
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
      // 1. Authenticate with Supabase Cloud Auth
      const { data, error: supaError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (supaError) {
        // If email not confirmed yet in Supabase
        if (supaError.message.toLowerCase().includes("email not confirmed")) {
          router.push(`/verify-email?email=${encodeURIComponent(email.trim())}`);
          return;
        }

        // Fallback to local auth
        const res = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        const localData = await res.json();
        if (!res.ok) {
          throw new Error(localData.error?.message || supaError.message || "Login failed");
        }
        router.push("/");
        router.refresh();
        return;
      }

      if (data.user) {
        // Sync verified session with backend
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
      else setError("Login failed");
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
          <p style={{ color: "var(--primary)", fontSize: 13 }}>Sign in to access your workbench</p>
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
              Password
            </label>
            <input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              placeholder="••••••••••••"
              style={{ width: "100%" }}
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary" style={{ width: "100%", padding: "8px 0", marginTop: 8 }}>
            {loading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div style={{ marginTop: 24, textAlign: "center", fontSize: 13, color: "var(--primary)" }}>
          Don&apos;t have an account?{" "}
          <Link href="/signup" style={{ color: "var(--secondary)", textDecoration: "none", fontWeight: 500 }}>
            Create one
          </Link>
        </div>
      </div>
    </div>
  );
}
