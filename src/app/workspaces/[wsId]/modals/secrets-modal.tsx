"use client";

import { useState, useEffect } from "react";

interface SecretMeta {
  name: string;
  updatedAt: string;
}

export default function SecretsModal({
  workspaceId,
  isOpen,
  onClose,
  onSecretsChanged,
}: {
  workspaceId: string;
  isOpen: boolean;
  onClose: () => void;
  onSecretsChanged: () => void;
}) {
  const [secrets, setSecrets] = useState<SecretMeta[]>([]);
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let ignore = false;
    fetch(`/api/workspaces/${workspaceId}/secrets`)
      .then((res) => res.json())
      .then((data) => {
        if (!ignore && data.data) {
          setSecrets(data.data);
        }
      })
      .catch(() => {
        if (!ignore) setError("Failed to load secrets");
      });
    return () => {
      ignore = true;
    };
  }, [isOpen, workspaceId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/secrets`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim().toUpperCase(), value }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to set secret");

      setName("");
      setValue("");
      const refresh = await fetch(`/api/workspaces/${workspaceId}/secrets`);
      const refData = await refresh.json();
      if (refData.data) setSecrets(refData.data);
      onSecretsChanged();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Failed to set secret");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (secretName: string) => {
    if (!confirm(`Are you sure you want to delete secret "${secretName}"?`)) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/secrets/${secretName}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete secret");
      const refresh = await fetch(`/api/workspaces/${workspaceId}/secrets`);
      const refData = await refresh.json();
      if (refData.data) setSecrets(refData.data);
      onSecretsChanged();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(3, 4, 7, 0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, backdropFilter: "blur(2px)" }}>
      <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border-bright)", borderRadius: 8, width: 600, maxWidth: "90vw", maxHeight: "85vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <header style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-dim)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ fontSize: 16, color: "var(--primary-bright)", fontWeight: 600 }}>Secure Auth Secrets</h2>
            <p style={{ fontSize: 12, color: "var(--primary)", marginTop: 2 }}>
              Stored encrypted (AES-256-GCM). Referenced as <code style={{ color: "var(--secondary)" }}>{"{{secret:NAME}}"}</code>. Values never leave the server.
            </p>
          </div>
          <button onClick={onClose} className="btn-secondary" style={{ padding: "4px 8px", fontSize: 12 }}>✕</button>
        </header>

        <div style={{ padding: 20, flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 20 }}>
          {error && (
            <div role="alert" style={{ background: "rgba(255, 92, 92, 0.15)", border: "1px solid rgba(255, 92, 92, 0.4)", color: "#ff8080", padding: "8px 12px", borderRadius: 4, fontSize: 12 }}>
              {error}
            </div>
          )}

          {/* Add / update secret form */}
          <form onSubmit={handleSave} style={{ background: "var(--bg-subtle)", padding: 14, borderRadius: 6, border: "1px solid var(--border-dim)", display: "flex", flexDirection: "column", gap: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--primary-bright)" }}>Add or Update Secret</span>
            <div style={{ display: "flex", gap: 10 }}>
              <input
                placeholder="SECRET_NAME (e.g. API_KEY)"
                value={name}
                onChange={(e) => setName(e.target.value.toUpperCase())}
                pattern="^[A-Za-z][A-Za-z0-9_]{0,63}$"
                required
                style={{ flex: 1, fontFamily: "var(--font-mono)", fontSize: 12 }}
              />
              <input
                type="password"
                placeholder="Secret value (min 4 chars)"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                minLength={4}
                required
                style={{ flex: 1.5, fontFamily: "var(--font-mono)", fontSize: 12 }}
              />
              <button type="submit" disabled={loading || !name.trim() || value.length < 4} className="btn-primary" style={{ fontSize: 12, padding: "6px 14px" }}>
                Save Secret
              </button>
            </div>
          </form>

          {/* Existing secrets table */}
          <div>
            <div style={{ fontSize: 12, color: "var(--primary)", marginBottom: 8, fontWeight: 500 }}>Configured Secrets</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {secrets.map((s) => (
                <div
                  key={s.name}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "8px 12px",
                    background: "var(--bg-subtle)",
                    border: "1px solid var(--border-dim)",
                    borderRadius: 4,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <span style={{ fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--primary-bright)", fontWeight: 600 }}>
                      {s.name}
                    </span>
                    <span style={{ fontSize: 11, color: "var(--primary)", background: "var(--bg-elevated)", padding: "2px 6px", borderRadius: 3 }}>
                      Encrypted (write-only)
                    </span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span style={{ fontSize: 11, color: "var(--primary)" }}>
                      Updated {new Date(s.updatedAt).toLocaleDateString()}
                    </span>
                    <button onClick={() => handleDelete(s.name)} className="btn-secondary" style={{ padding: "4px 8px", fontSize: 11, color: "var(--status-fail)" }}>
                      Delete
                    </button>
                  </div>
                </div>
              ))}
              {secrets.length === 0 && (
                <div style={{ padding: 24, textAlign: "center", color: "var(--primary)", fontSize: 12, background: "var(--bg-subtle)", borderRadius: 4 }}>
                  No secrets configured in this workspace yet.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
