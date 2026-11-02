"use client";

import { useState, useEffect } from "react";
import type { Role } from "@/domain/model";

interface Member {
  userId: string;
  email: string;
  role: Role;
}

export default function MembersModal({
  workspaceId,
  userRole,
  isOpen,
  onClose,
}: {
  workspaceId: string;
  userRole: Role;
  isOpen: boolean;
  onClose: () => void;
}) {
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let ignore = false;
    fetch(`/api/workspaces/${workspaceId}/members`)
      .then((res) => res.json())
      .then((data) => {
        if (!ignore && data.data) {
          setMembers(data.data);
        }
      })
      .catch(() => {
        if (!ignore) setError("Failed to load members");
      });
    return () => {
      ignore = true;
    };
  }, [isOpen, workspaceId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to add collaborator");

      setEmail("");
      setMembers(data.data);
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Failed to add collaborator");
    } finally {
      setLoading(false);
    }
  };

  const handleRemove = async (userId: string) => {
    if (!confirm("Are you sure you want to remove this member?")) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/members?userId=${userId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to remove member");
      setMembers(data.data);
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(3, 4, 7, 0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, backdropFilter: "blur(2px)" }}>
      <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border-bright)", borderRadius: 8, width: 560, maxWidth: "90vw", maxHeight: "85vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <header style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-dim)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ fontSize: 16, color: "var(--primary-bright)", fontWeight: 600 }}>Workspace Members & Access</h2>
            <p style={{ fontSize: 12, color: "var(--primary)", marginTop: 2 }}>
              Role-based access control (RBAC): Owner, Editor, Viewer
            </p>
          </div>
          <button onClick={onClose} className="btn-secondary" style={{ padding: "4px 8px", fontSize: 12 }}>✕</button>
        </header>

        <div style={{ padding: 20, flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 16 }}>
          {error && (
            <div role="alert" style={{ background: "rgba(255, 92, 92, 0.15)", border: "1px solid rgba(255, 92, 92, 0.4)", color: "#ff8080", padding: "8px 12px", borderRadius: 4, fontSize: 12 }}>
              {error}
            </div>
          )}

          {userRole === "owner" && (
            <form onSubmit={handleAdd} style={{ background: "var(--bg-subtle)", padding: 12, borderRadius: 6, border: "1px solid var(--border-dim)", display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="email"
                placeholder="User email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                style={{ flex: 2, fontSize: 12 }}
              />
              <select value={role} onChange={(e) => setRole(e.target.value as "editor" | "viewer")} style={{ flex: 1, fontSize: 12 }}>
                <option value="editor">Editor (edit/run)</option>
                <option value="viewer">Viewer (read-only)</option>
              </select>
              <button type="submit" disabled={loading || !email.trim()} className="btn-primary" style={{ fontSize: 12, padding: "6px 12px" }}>
                Add
              </button>
            </form>
          )}

          <div>
            <div style={{ fontSize: 12, color: "var(--primary)", marginBottom: 8, fontWeight: 500 }}>Current Members</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {members.map((m) => (
                <div
                  key={m.userId}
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
                  <div>
                    <div style={{ fontSize: 13, color: "var(--primary-bright)", fontWeight: 500 }}>{m.email}</div>
                    <div style={{ fontSize: 11, color: "var(--primary)", textTransform: "capitalize" }}>{m.role}</div>
                  </div>
                  {userRole === "owner" && m.role !== "owner" && (
                    <button onClick={() => handleRemove(m.userId)} className="btn-secondary" style={{ padding: "3px 8px", fontSize: 11, color: "var(--status-fail)" }}>
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
