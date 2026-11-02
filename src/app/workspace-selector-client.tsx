"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function WorkspaceSelectorClient({ userEmail }: { userEmail: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to create workspace");
      router.push(`/workspaces/${data.data.id}`);
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Failed to create workspace");
    } finally {
      setCreating(false);
    }
  };

  const handleSeedDemo = async () => {
    setError(null);
    setSeeding(true);
    try {
      const res = await fetch("/api/workspaces/seed", {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to seed demo workspace");
      router.push(`/workspaces/${data.data.workspaceId}`);
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Failed to seed demo");
    } finally {
      setSeeding(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--bg-harbor)" }}>
      <header style={{ padding: "16px 24px", borderBottom: "1px solid var(--border-dim)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 22 }}>⚓</span>
          <span style={{ fontWeight: 700, letterSpacing: 0.5, color: "var(--primary-bright)" }}>API HARBOR</span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span style={{ fontSize: 13, color: "var(--primary)" }}>{userEmail}</span>
          <button onClick={handleLogout} className="btn-secondary" style={{ padding: "4px 10px", fontSize: 12 }}>
            Sign out
          </button>
        </div>
      </header>

      <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
        <div style={{ maxWidth: 440, width: "100%", background: "var(--bg-surface)", border: "1px solid var(--border-dim)", borderRadius: 8, padding: 32 }}>
          <h1 style={{ fontSize: 18, color: "var(--primary-bright)", marginBottom: 8, fontWeight: 600 }}>Create Your First Workspace</h1>
          <p style={{ color: "var(--primary)", fontSize: 13, marginBottom: 24 }}>
            API Harbor organizes your requests, environments, secrets and assertion history within workspaces.
          </p>

          {error && (
            <div role="alert" style={{ background: "rgba(255, 92, 92, 0.15)", border: "1px solid rgba(255, 92, 92, 0.4)", color: "#ff8080", padding: "8px 12px", borderRadius: 4, marginBottom: 16, fontSize: 13 }}>
              {error}
            </div>
          )}

          <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label htmlFor="ws-name" style={{ display: "block", fontSize: 12, marginBottom: 6, fontWeight: 500, color: "var(--primary)" }}>
                Workspace Name
              </label>
              <input
                id="ws-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Payments Platform, Mobile API"
                required
                style={{ width: "100%" }}
              />
            </div>
            <button type="submit" disabled={creating || !name.trim()} className="btn-primary" style={{ padding: "8px 0" }}>
              {creating ? "Creating..." : "Create Workspace"}
            </button>
          </form>

          <div style={{ margin: "24px 0", display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ flex: 1, height: 1, background: "var(--border-dim)" }} />
            <span style={{ fontSize: 11, color: "var(--primary)", textTransform: "uppercase", letterSpacing: 1 }}>or</span>
            <div style={{ flex: 1, height: 1, background: "var(--border-dim)" }} />
          </div>

          <div>
            <button
              onClick={handleSeedDemo}
              disabled={seeding}
              className="btn-secondary"
              style={{ width: "100%", padding: "10px 0", justifyContent: "center", gap: 8 }}
            >
              <span>🧪</span>
              <span>{seeding ? "Provisioning..." : "Seed Synthetic Demo Workspace"}</span>
            </button>
            <p style={{ marginTop: 8, fontSize: 11, color: "var(--highlight)", textAlign: "center" }}>
              Pre-populates an isolated workspace with synthetic mock APIs, assertions, and contracts.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
