"use client";

import { useState, useEffect, useCallback } from "react";
import type { EnvVar } from "@/domain/model";

interface Environment {
  id: string;
  name: string;
  variables: EnvVar[];
}

export default function EnvironmentsModal({
  workspaceId,
  isOpen,
  onClose,
  onEnvironmentChanged,
}: {
  workspaceId: string;
  isOpen: boolean;
  onClose: () => void;
  onEnvironmentChanged: () => void;
}) {
  const [environments, setEnvironments] = useState<Environment[]>([]);
  const [selectedEnvId, setSelectedEnvId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [variables, setVariables] = useState<EnvVar[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectEnv = useCallback((env: Environment) => {
    setSelectedEnvId(env.id);
    setName(env.name);
    setVariables(env.variables || []);
    setError(null);
  }, []);

  const fetchEnvironments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/environments`);
      const data = await res.json();
      if (res.ok && data.data) {
        setEnvironments(data.data);
        if (data.data.length > 0) {
          selectEnv(data.data[0]);
        }
      }
    } catch {
      setError("Failed to load environments");
    } finally {
      setLoading(false);
    }
  }, [workspaceId, selectEnv]);

  useEffect(() => {
    if (!isOpen) return;
    let ignore = false;
    fetch(`/api/workspaces/${workspaceId}/environments`)
      .then((res) => res.json())
      .then((data) => {
        if (!ignore && data.data) {
          setEnvironments(data.data);
          if (data.data.length > 0) {
            selectEnv(data.data[0]);
          }
        }
      })
      .catch(() => {
        if (!ignore) setError("Failed to load environments");
      });
    return () => {
      ignore = true;
    };
  }, [isOpen, workspaceId, selectEnv]);

  const handleCreateNew = () => {
    setSelectedEnvId("new");
    setName("New Environment");
    setVariables([{ key: "baseUrl", value: "https://api.example.com" }]);
    setError(null);
  };

  const handleSave = async () => {
    setError(null);
    setLoading(true);
    try {
      const isNew = selectedEnvId === "new";
      const url = isNew
        ? `/api/workspaces/${workspaceId}/environments`
        : `/api/workspaces/${workspaceId}/environments/${selectedEnvId}`;
      const method = isNew ? "POST" : "PATCH";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, variables }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to save environment");

      await fetchEnvironments();
      if (isNew && data.data) {
        selectEnv(data.data);
      }
      onEnvironmentChanged();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Failed to save environment");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedEnvId || selectedEnvId === "new") return;
    if (!confirm(`Are you sure you want to delete environment "${name}"?`)) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/environments/${selectedEnvId}`, {
        method: "DELETE",
      });
      if (!res.ok) throw new Error("Failed to delete environment");
      setSelectedEnvId(null);
      await fetchEnvironments();
      onEnvironmentChanged();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const updateVar = (idx: number, key: string, value: string) => {
    const next = [...variables];
    next[idx] = { key, value };
    setVariables(next);
  };

  const addVar = () => {
    setVariables([...variables, { key: "", value: "" }]);
  };

  const removeVar = (idx: number) => {
    setVariables(variables.filter((_, i) => i !== idx));
  };

  if (!isOpen) return null;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(3, 4, 7, 0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, backdropFilter: "blur(2px)" }}>
      <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border-bright)", borderRadius: 8, width: 720, maxWidth: "90vw", maxHeight: "85vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <header style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-dim)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontSize: 16, color: "var(--primary-bright)", fontWeight: 600 }}>Manage Environments</h2>
          <button onClick={onClose} className="btn-secondary" style={{ padding: "4px 8px", fontSize: 12 }}>✕</button>
        </header>

        <div style={{ display: "flex", flex: 1, minHeight: 400, overflow: "hidden" }}>
          {/* Environments list */}
          <div style={{ width: 220, borderRight: "1px solid var(--border-dim)", background: "var(--bg-subtle)", padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
            <button onClick={handleCreateNew} className="btn-secondary" style={{ width: "100%", fontSize: 12, justifyContent: "center" }}>
              + New Environment
            </button>
            <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 4 }}>
              {environments.map((env) => (
                <button
                  key={env.id}
                  onClick={() => selectEnv(env)}
                  style={{
                    textAlign: "left",
                    padding: "8px 12px",
                    borderRadius: 4,
                    background: selectedEnvId === env.id ? "var(--bg-elevated)" : "transparent",
                    color: selectedEnvId === env.id ? "var(--secondary)" : "var(--primary-bright)",
                    border: selectedEnvId === env.id ? "1px solid var(--border-bright)" : "1px solid transparent",
                    fontSize: 13,
                  }}
                >
                  {env.name}
                </button>
              ))}
            </div>
          </div>

          {/* Variables editor */}
          <div style={{ flex: 1, padding: 20, display: "flex", flexDirection: "column", overflowY: "auto" }}>
            {selectedEnvId ? (
              <>
                {error && (
                  <div role="alert" style={{ background: "rgba(255, 92, 92, 0.15)", border: "1px solid rgba(255, 92, 92, 0.4)", color: "#ff8080", padding: "8px 12px", borderRadius: 4, marginBottom: 16, fontSize: 12 }}>
                    {error}
                  </div>
                )}

                <div style={{ marginBottom: 16 }}>
                  <label htmlFor="env-name-input" style={{ display: "block", fontSize: 12, color: "var(--primary)", marginBottom: 4 }}>Environment Name</label>
                  <input
                    id="env-name-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    style={{ width: "100%", fontSize: 13 }}
                  />
                </div>

                <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                    <span style={{ fontSize: 12, color: "var(--primary)" }}>Variables (referenced as {"{{variable}}"})</span>
                    <button onClick={addVar} className="btn-secondary" style={{ padding: "3px 8px", fontSize: 11 }}>+ Add Variable</button>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {variables.map((v, i) => (
                      <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input
                          placeholder="Variable name (e.g. baseUrl)"
                          value={v.key}
                          onChange={(e) => updateVar(i, e.target.value, v.value)}
                          style={{ flex: 1, fontFamily: "var(--font-mono)", fontSize: 12 }}
                        />
                        <input
                          placeholder="Value"
                          value={v.value}
                          onChange={(e) => updateVar(i, v.key, e.target.value)}
                          style={{ flex: 2, fontFamily: "var(--font-mono)", fontSize: 12 }}
                        />
                        <button onClick={() => removeVar(i)} className="btn-secondary" style={{ padding: "6px 8px", color: "var(--status-fail)" }}>✕</button>
                      </div>
                    ))}
                    {variables.length === 0 && (
                      <div style={{ color: "var(--primary)", fontSize: 12, padding: 12, textAlign: "center", background: "var(--bg-subtle)", borderRadius: 4 }}>
                        No variables defined yet.
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 24, paddingTop: 16, borderTop: "1px solid var(--border-dim)" }}>
                  {selectedEnvId !== "new" ? (
                    <button onClick={handleDelete} className="btn-danger" style={{ fontSize: 12 }}>Delete Environment</button>
                  ) : <div />}
                  <button onClick={handleSave} disabled={loading || !name.trim()} className="btn-primary" style={{ fontSize: 12, padding: "6px 16px" }}>
                    {loading ? "Saving..." : "Save Environment"}
                  </button>
                </div>
              </>
            ) : (
              <div style={{ margin: "auto", color: "var(--primary)", fontSize: 13 }}>
                Select an environment or create a new one.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
