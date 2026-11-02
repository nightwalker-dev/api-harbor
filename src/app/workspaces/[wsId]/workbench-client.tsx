"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import type { Role, HttpMethod, KeyValue, AuthConfig, RequestBody, Assertion } from "@/domain/model";
import type { WorkspaceSummary, WorkspaceTree } from "@/server/repos/workspaces";
import type { AssertionResult } from "@/domain/assertions";
import type { Evidence } from "@/server/db/schema";
import type { HistoryPoint, HistoryStats } from "@/domain/history";
import EnvironmentsModal from "./modals/environments-modal";
import SecretsModal from "./modals/secrets-modal";
import OpenApiImportModal from "./modals/openapi-import-modal";
import OpenApiExportModal from "./modals/openapi-export-modal";
import MembersModal from "./modals/members-modal";
import { AnchorIcon, GearIcon, ShieldLockIcon, PlusIcon } from "../../components/icons";

interface ActiveRequestState {
  id: string;
  collectionId: string;
  name: string;
  method: HttpMethod;
  url: string;
  headers: KeyValue[];
  query: KeyValue[];
  body: RequestBody;
  auth: AuthConfig;
  assertions: Assertion[];
  responseSchema: Record<string, unknown> | null;
}

interface LastRunState {
  status: number | null;
  durationMs: number;
  ok: boolean;
  errorClass: string | null;
  errorMessage: string | null;
  assertionResults: AssertionResult[];
  evidence: Evidence;
}

export default function WorkbenchClient({
  userEmail,
  allWorkspaces,
  initialTree,
}: {
  userEmail: string;
  allWorkspaces: WorkspaceSummary[];
  initialTree: WorkspaceTree & { role: Role };
}) {
  const router = useRouter();
  const workspace = initialTree.workspace;
  const isSyntheticDemo = workspace.name.toLowerCase().includes("synthetic demo");

  // Navigation & layout state
  const [tree, setTree] = useState(initialTree);
  const [selectedEnvId, setSelectedEnvId] = useState<string>(
    initialTree.environments[0]?.id || ""
  );

  // Active request state
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);
  const [activeReq, setActiveReq] = useState<ActiveRequestState | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [berthTab, setBerthTab] = useState<"params" | "headers" | "body" | "auth" | "assertions" | "schema">("params");

  // Running & Logbook state
  const [running, setRunning] = useState(false);
  const [lastRun, setLastRun] = useState<LastRunState | null>(null);
  const [logbookTab, setLogbookTab] = useState<"response" | "evidence" | "assertions" | "history">("response");
  const [history, setHistory] = useState<{ points: HistoryPoint[]; stats: HistoryStats } | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Modals
  const [isEnvModalOpen, setIsEnvModalOpen] = useState(false);
  const [isSecretsModalOpen, setIsSecretsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isMembersModalOpen, setIsMembersModalOpen] = useState(false);

  // Status message / errors
  const [globalBanner, setGlobalBanner] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const loadHistory = useCallback(async (reqId: string, envId?: string) => {
    setLoadingHistory(true);
    try {
      const q = new URLSearchParams({ requestId: reqId });
      if (envId) q.set("environmentId", envId);
      const res = await fetch(`/api/workspaces/${workspace.id}/history?${q.toString()}`);
      const data = await res.json();
      if (res.ok && data.data) {
        setHistory(data.data);
      }
    } catch {
      // ignore
    } finally {
      setLoadingHistory(false);
    }
  }, [workspace.id]);

  const loadRequest = useCallback(async (reqId: string) => {
    try {
      const res = await fetch(`/api/workspaces/${workspace.id}/requests/${reqId}`);
      const data = await res.json();
      if (res.ok && data.data) {
        setSelectedReqId(reqId);
        setActiveReq(data.data);
        setIsDirty(false);
        loadHistory(reqId, selectedEnvId);
      }
    } catch {
      setGlobalBanner({ type: "error", message: "Failed to load request" });
    }
  }, [workspace.id, selectedEnvId, loadHistory]);

  const refreshTree = useCallback(async () => {
    try {
      const res = await fetch(`/api/workspaces/${workspace.id}`);
      const data = await res.json();
      if (res.ok && data.data) {
        setTree(data.data);
      }
    } catch {
      // ignore
    }
  }, [workspace.id]);

  // Select first request on initial load if available
  useEffect(() => {
    const firstReqId = tree.collections[0]?.requests[0]?.id;
    if (!selectedReqId && firstReqId) {
      let ignore = false;
      fetch(`/api/workspaces/${workspace.id}/requests/${firstReqId}`)
        .then((res) => res.json())
        .then((data) => {
          if (!ignore && data.data) {
            setSelectedReqId(firstReqId);
            setActiveReq(data.data);
            setIsDirty(false);
          }
        })
        .catch(() => {
          // ignore
        });
      return () => {
        ignore = true;
      };
    }
  }, [tree, selectedReqId, workspace.id]);

  const handleSaveRequest = useCallback(async () => {
    if (!activeReq || !selectedReqId) return;
    try {
      const res = await fetch(`/api/workspaces/${workspace.id}/requests/${selectedReqId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: activeReq.name,
          method: activeReq.method,
          url: activeReq.url,
          headers: activeReq.headers,
          query: activeReq.query,
          body: activeReq.body,
          auth: activeReq.auth,
          assertions: activeReq.assertions,
          responseSchema: activeReq.responseSchema,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Failed to save request");

      setIsDirty(false);
      setGlobalBanner({ type: "success", message: "Request saved" });
      setTimeout(() => setGlobalBanner(null), 2500);
      refreshTree();
    } catch (err: unknown) {
      if (err instanceof Error) setGlobalBanner({ type: "error", message: err.message });
    }
  }, [activeReq, selectedReqId, workspace.id, refreshTree]);

  const handleRun = useCallback(async () => {
    if (!activeReq || !selectedReqId || running) return;

    // Auto-save before running if modified
    if (isDirty) {
      await handleSaveRequest();
    }

    setRunning(true);
    setGlobalBanner(null);

    try {
      const res = await fetch(`/api/workspaces/${workspace.id}/runs`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: selectedReqId,
          environmentId: selectedEnvId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Execution failed");

      const runDetails = data.data.results?.[0];
      if (runDetails) {
        setLastRun({
          status: runDetails.status,
          durationMs: runDetails.durationMs,
          ok: runDetails.ok,
          errorClass: runDetails.errorClass,
          errorMessage: runDetails.errorMessage,
          assertionResults: runDetails.assertionResults || [],
          evidence: runDetails.evidence,
        });
      }
      loadHistory(selectedReqId, selectedEnvId);
    } catch (err: unknown) {
      if (err instanceof Error) setGlobalBanner({ type: "error", message: err.message });
    } finally {
      setRunning(false);
    }
  }, [activeReq, selectedReqId, running, isDirty, handleSaveRequest, selectedEnvId, workspace.id, loadHistory]);

  // Keyboard shortcut: Cmd+Enter or Ctrl+Enter to Run
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        handleRun();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleRun]);

  const handleCreateCollection = async () => {
    const name = prompt("Enter new collection name:");
    if (!name || !name.trim()) return;
    try {
      const res = await fetch(`/api/workspaces/${workspace.id}/collections`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      if (res.ok) refreshTree();
    } catch {
      // ignore
    }
  };

  const handleCreateRequest = async (collectionId: string) => {
    const name = prompt("Enter request name:", "New Request");
    if (!name || !name.trim()) return;
    try {
      const res = await fetch(`/api/workspaces/${workspace.id}/requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collectionId,
          name: name.trim(),
          method: "GET",
          url: "{{baseUrl}}/api/v1/resource",
        }),
      });
      const data = await res.json();
      if (res.ok && data.data) {
        await refreshTree();
        loadRequest(data.data.id);
      }
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div style={{ height: "100vh", display: "flex", flexDirection: "column", background: "var(--bg-harbor)" }}>
      {/* Synthetic Demo Banner if labelled */}
      {isSyntheticDemo && (
        <div style={{ background: "rgba(232, 210, 181, 0.15)", borderBottom: "1px solid rgba(232, 210, 181, 0.3)", color: "var(--highlight)", padding: "4px 16px", fontSize: 11, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span>🧪 <strong>SYNTHETIC DEMO WORKSPACE:</strong> Sample mock APIs, assertions, and contracts. No live production metric is represented.</span>
          <span style={{ fontSize: 10, opacity: 0.8 }}>Read-only / isolated sandbox</span>
        </div>
      )}

      {/* Global Notification Banner */}
      {globalBanner && (
        <div style={{ background: globalBanner.type === "success" ? "rgba(212, 255, 36, 0.15)" : "rgba(255, 92, 92, 0.15)", borderBottom: `1px solid ${globalBanner.type === "success" ? "rgba(212, 255, 36, 0.3)" : "rgba(255, 92, 92, 0.3)"}`, color: globalBanner.type === "success" ? "var(--secondary)" : "#ff8080", padding: "6px 16px", fontSize: 12, display: "flex", justifyContent: "space-between" }}>
          <span>{globalBanner.message}</span>
          <button onClick={() => setGlobalBanner(null)} style={{ color: "inherit", padding: 0 }}>✕</button>
        </div>
      )}

      {/* Top Navbar */}
      <header style={{ height: 48, background: "var(--bg-surface)", borderBottom: "1px solid var(--border-dim)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 16px", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <AnchorIcon width={18} height={18} style={{ color: "#3a7cf0" }} />
            <span style={{ fontWeight: 700, color: "var(--primary-bright)", letterSpacing: 0.5, fontSize: 13 }}>API HARBOR</span>
          </div>

          {/* Workspace Switcher */}
          <select
            value={workspace.id}
            onChange={(e) => router.push(`/workspaces/${e.target.value}`)}
            style={{ fontSize: 12, padding: "4px 8px", background: "var(--bg-subtle)", border: "1px solid var(--border-dim)", color: "var(--primary-bright)", maxWidth: 180 }}
          >
            {allWorkspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.role})
              </option>
            ))}
          </select>
        </div>

        {/* Center: Environment picker & Security secrets shortcut */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, background: "var(--bg-subtle)", border: "1px solid var(--border-dim)", borderRadius: 4, padding: "2px 6px" }}>
            <span style={{ fontSize: 11, color: "var(--primary)" }}>Env:</span>
            <select
              value={selectedEnvId}
              onChange={(e) => {
                setSelectedEnvId(e.target.value);
                if (selectedReqId) loadHistory(selectedReqId, e.target.value);
              }}
              style={{ fontSize: 12, border: "none", background: "transparent", color: "var(--secondary)", padding: 0 }}
            >
              <option value="">No Environment</option>
              {tree.environments.map((env) => (
                <option key={env.id} value={env.id}>{env.name}</option>
              ))}
            </select>
            <button onClick={() => setIsEnvModalOpen(true)} className="btn-secondary" style={{ padding: "3px 6px", display: "inline-flex", alignItems: "center" }} title="Configure Environments">
              <GearIcon width={12} height={12} />
            </button>
          </div>

          <button onClick={() => setIsSecretsModalOpen(true)} className="btn-secondary" style={{ fontSize: 11, padding: "4px 8px", display: "inline-flex", alignItems: "center", gap: 6 }}>
            <ShieldLockIcon width={13} height={13} style={{ color: "#3a7cf0" }} />
            <span>Secrets ({tree.secretNames.length})</span>
          </button>
        </div>

        {/* Right tools */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button onClick={() => setIsImportModalOpen(true)} className="btn-secondary" style={{ fontSize: 11, padding: "4px 8px" }}>
            Import OpenAPI
          </button>
          <button onClick={() => setIsExportModalOpen(true)} className="btn-secondary" style={{ fontSize: 11, padding: "4px 8px" }}>
            Export OpenAPI
          </button>
          <button onClick={() => setIsMembersModalOpen(true)} className="btn-secondary" style={{ fontSize: 11, padding: "4px 8px" }}>
            Members ({tree.role})
          </button>
          <button onClick={handleLogout} className="btn-secondary" style={{ fontSize: 11, padding: "4px 8px" }} title={userEmail}>
            Sign out
          </button>
        </div>
      </header>

      {/* Main 3-Pane Harbor Layout */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {/* PANE 1: MANIFEST (Collections & Request Tree) */}
        <aside
          style={{
            width: 280,
            background: "var(--bg-surface)",
            borderRight: "1px solid var(--border-dim)",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--border-dim)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: "var(--primary)", textTransform: "uppercase" }}>
              MANIFEST
            </span>
            <button onClick={handleCreateCollection} className="btn-secondary" style={{ padding: "2px 8px", fontSize: 11, display: "inline-flex", alignItems: "center", gap: 4 }}>
              <PlusIcon width={11} height={11} />
              <span>Collection</span>
            </button>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "8px 6px" }}>
            {tree.collections.map((col) => (
              <div key={col.id} style={{ marginBottom: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 8px" }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--primary-bright)" }} title={col.description}>
                    📁 {col.name}
                  </span>
                  <button onClick={() => handleCreateRequest(col.id)} style={{ padding: "1px 5px", fontSize: 11, color: "var(--primary)" }}>
                    +
                  </button>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 2, paddingLeft: 8, marginTop: 2 }}>
                  {col.requests.map((r) => (
                    <button
                      key={r.id}
                      onClick={() => loadRequest(r.id)}
                      style={{
                        textAlign: "left",
                        padding: "5px 8px",
                        borderRadius: 4,
                        fontSize: 12,
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        background: selectedReqId === r.id ? "var(--bg-elevated)" : "transparent",
                        border: selectedReqId === r.id ? "1px solid var(--border-bright)" : "1px solid transparent",
                      }}
                    >
                      <span className={`badge-method badge-${r.method}`}>{r.method}</span>
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: selectedReqId === r.id ? "var(--primary-bright)" : "var(--primary)" }}>
                        {r.name}
                      </span>
                    </button>
                  ))}
                  {col.requests.length === 0 && (
                    <div style={{ fontSize: 11, color: "var(--primary)", padding: "4px 8px", fontStyle: "italic" }}>
                      No requests yet
                    </div>
                  )}
                </div>
              </div>
            ))}

            {tree.collections.length === 0 && (
              <div style={{ padding: 20, textAlign: "center", color: "var(--primary)", fontSize: 12 }}>
                No collections yet.<br />
                <button onClick={handleCreateCollection} className="btn-secondary" style={{ marginTop: 8, fontSize: 11 }}>
                  Create First Collection
                </button>
              </div>
            )}
          </div>
        </aside>

        {/* PANE 2: BERTH (Request Editor) */}
        <section
          style={{
            flex: 1.1,
            borderRight: "1px solid var(--border-dim)",
            display: "flex",
            flexDirection: "column",
            background: "var(--bg-harbor)",
            overflow: "hidden",
          }}
        >
          {activeReq ? (
            <>
              {/* URL & Method Toolbar */}
              <div style={{ padding: 12, borderBottom: "1px solid var(--border-dim)", display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <input
                    value={activeReq.name}
                    onChange={(e) => {
                      setActiveReq({ ...activeReq, name: e.target.value });
                      setIsDirty(true);
                    }}
                    style={{ fontSize: 14, fontWeight: 600, background: "transparent", border: "none", color: "var(--primary-bright)", width: "70%" }}
                  />
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {isDirty && (
                      <span style={{ fontSize: 11, color: "var(--highlight)", fontStyle: "italic" }}>Unsaved changes</span>
                    )}
                    <button onClick={handleSaveRequest} className="btn-secondary" style={{ fontSize: 11, padding: "4px 10px" }}>
                      Save
                    </button>
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8 }}>
                  <select
                    value={activeReq.method}
                    onChange={(e) => {
                      setActiveReq({ ...activeReq, method: e.target.value as HttpMethod });
                      setIsDirty(true);
                    }}
                    style={{ fontFamily: "var(--font-mono)", fontWeight: 700, fontSize: 12, width: 95 }}
                  >
                    <option value="GET">GET</option>
                    <option value="POST">POST</option>
                    <option value="PUT">PUT</option>
                    <option value="PATCH">PATCH</option>
                    <option value="DELETE">DELETE</option>
                    <option value="HEAD">HEAD</option>
                    <option value="OPTIONS">OPTIONS</option>
                  </select>

                  <input
                    value={activeReq.url}
                    onChange={(e) => {
                      setActiveReq({ ...activeReq, url: e.target.value });
                      setIsDirty(true);
                    }}
                    placeholder="{{baseUrl}}/path/to/resource"
                    style={{ flex: 1, fontFamily: "var(--font-mono)", fontSize: 12 }}
                  />

                  <button
                    onClick={handleRun}
                    disabled={running}
                    className="btn-primary"
                    style={{ padding: "0 18px", gap: 6, fontSize: 12 }}
                    title="Run request (Ctrl/Cmd + Enter)"
                  >
                    {running ? "Sending..." : "▶ Send"}
                  </button>
                </div>
              </div>

              {/* Berth Subtabs */}
              <div style={{ display: "flex", borderBottom: "1px solid var(--border-dim)", background: "var(--bg-subtle)" }}>
                {[
                  { id: "params", label: `Params (${activeReq.query.filter(q => q.enabled).length})` },
                  { id: "headers", label: `Headers (${activeReq.headers.filter(h => h.enabled).length})` },
                  { id: "body", label: `Body (${activeReq.body.mode})` },
                  { id: "auth", label: `Auth (${activeReq.auth.type})` },
                  { id: "assertions", label: `Assertions (${activeReq.assertions.length})` },
                  { id: "schema", label: "Response Schema" },
                ].map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setBerthTab(t.id as typeof berthTab)}
                    style={{
                      padding: "8px 12px",
                      fontSize: 11,
                      borderBottom: berthTab === t.id ? "2px solid var(--secondary)" : "2px solid transparent",
                      color: berthTab === t.id ? "var(--secondary)" : "var(--primary)",
                      fontWeight: berthTab === t.id ? 600 : 400,
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Tab Contents */}
              <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
                {/* PARAMS */}
                {berthTab === "params" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span style={{ fontSize: 12, color: "var(--primary)" }}>Query Parameters</span>
                      <button
                        onClick={() => {
                          setActiveReq({ ...activeReq, query: [...activeReq.query, { key: "", value: "", enabled: true }] });
                          setIsDirty(true);
                        }}
                        className="btn-secondary"
                        style={{ padding: "2px 8px", fontSize: 11 }}
                      >
                        + Add Param
                      </button>
                    </div>
                    {activeReq.query.map((q, idx) => (
                      <div key={idx} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input
                          type="checkbox"
                          checked={q.enabled}
                          onChange={(e) => {
                            const next = [...activeReq.query];
                            next[idx] = { ...q, enabled: e.target.checked };
                            setActiveReq({ ...activeReq, query: next });
                            setIsDirty(true);
                          }}
                        />
                        <input
                          placeholder="Key"
                          value={q.key}
                          onChange={(e) => {
                            const next = [...activeReq.query];
                            next[idx] = { ...q, key: e.target.value };
                            setActiveReq({ ...activeReq, query: next });
                            setIsDirty(true);
                          }}
                          style={{ flex: 1, fontFamily: "var(--font-mono)", fontSize: 11 }}
                        />
                        <input
                          placeholder="Value"
                          value={q.value}
                          onChange={(e) => {
                            const next = [...activeReq.query];
                            next[idx] = { ...q, value: e.target.value };
                            setActiveReq({ ...activeReq, query: next });
                            setIsDirty(true);
                          }}
                          style={{ flex: 2, fontFamily: "var(--font-mono)", fontSize: 11 }}
                        />
                        <button
                          onClick={() => {
                            setActiveReq({ ...activeReq, query: activeReq.query.filter((_, i) => i !== idx) });
                            setIsDirty(true);
                          }}
                          style={{ color: "var(--status-fail)" }}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* HEADERS */}
                {berthTab === "headers" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                      <span style={{ fontSize: 12, color: "var(--primary)" }}>Request Headers</span>
                      <button
                        onClick={() => {
                          setActiveReq({ ...activeReq, headers: [...activeReq.headers, { key: "", value: "", enabled: true }] });
                          setIsDirty(true);
                        }}
                        className="btn-secondary"
                        style={{ padding: "2px 8px", fontSize: 11 }}
                      >
                        + Add Header
                      </button>
                    </div>
                    {activeReq.headers.map((h, idx) => (
                      <div key={idx} style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input
                          type="checkbox"
                          checked={h.enabled}
                          onChange={(e) => {
                            const next = [...activeReq.headers];
                            next[idx] = { ...h, enabled: e.target.checked };
                            setActiveReq({ ...activeReq, headers: next });
                            setIsDirty(true);
                          }}
                        />
                        <input
                          placeholder="Header Name"
                          value={h.key}
                          onChange={(e) => {
                            const next = [...activeReq.headers];
                            next[idx] = { ...h, key: e.target.value };
                            setActiveReq({ ...activeReq, headers: next });
                            setIsDirty(true);
                          }}
                          style={{ flex: 1, fontFamily: "var(--font-mono)", fontSize: 11 }}
                        />
                        <input
                          placeholder="Header Value"
                          value={h.value}
                          onChange={(e) => {
                            const next = [...activeReq.headers];
                            next[idx] = { ...h, value: e.target.value };
                            setActiveReq({ ...activeReq, headers: next });
                            setIsDirty(true);
                          }}
                          style={{ flex: 2, fontFamily: "var(--font-mono)", fontSize: 11 }}
                        />
                        <button
                          onClick={() => {
                            setActiveReq({ ...activeReq, headers: activeReq.headers.filter((_, i) => i !== idx) });
                            setIsDirty(true);
                          }}
                          style={{ color: "var(--status-fail)" }}
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* BODY */}
                {berthTab === "body" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                      <span style={{ fontSize: 12, color: "var(--primary)" }}>Content Mode:</span>
                      {(["none", "json", "text"] as const).map((m) => (
                        <label key={m} style={{ fontSize: 12, display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}>
                          <input
                            type="radio"
                            name="bodyMode"
                            checked={activeReq.body.mode === m}
                            onChange={() => {
                              setActiveReq({ ...activeReq, body: { ...activeReq.body, mode: m } });
                              setIsDirty(true);
                            }}
                          />
                          {m.toUpperCase()}
                        </label>
                      ))}
                    </div>

                    {activeReq.body.mode !== "none" && (
                      <textarea
                        rows={12}
                        value={activeReq.body.content}
                        onChange={(e) => {
                          setActiveReq({ ...activeReq, body: { ...activeReq.body, content: e.target.value } });
                          setIsDirty(true);
                        }}
                        placeholder={activeReq.body.mode === "json" ? "{\n  \"key\": \"value\"\n}" : "Raw text content"}
                        style={{ fontFamily: "var(--font-mono)", fontSize: 12, width: "100%", resize: "vertical" }}
                      />
                    )}
                  </div>
                )}

                {/* AUTH */}
                {berthTab === "auth" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                      <span style={{ fontSize: 12, color: "var(--primary)" }}>Auth Type:</span>
                      <select
                        value={activeReq.auth.type}
                        onChange={(e) => {
                          const val = e.target.value;
                          let nextAuth: AuthConfig;
                          if (val === "bearer") nextAuth = { type: "bearer", secretRef: tree.secretNames[0] || "API_TOKEN" };
                          else if (val === "basic") nextAuth = { type: "basic", username: "user", secretRef: tree.secretNames[0] || "PASSWORD" };
                          else if (val === "apiKey") nextAuth = { type: "apiKey", headerName: "X-API-Key", secretRef: tree.secretNames[0] || "API_KEY" };
                          else nextAuth = { type: "none" };
                          setActiveReq({ ...activeReq, auth: nextAuth });
                          setIsDirty(true);
                        }}
                        style={{ fontSize: 12 }}
                      >
                        <option value="none">No Auth</option>
                        <option value="bearer">Bearer Token (Secret Ref)</option>
                        <option value="basic">Basic Auth (Secret Ref)</option>
                        <option value="apiKey">API Key Header (Secret Ref)</option>
                      </select>
                    </div>

                    {activeReq.auth.type === "bearer" && (
                      <div>
                        <label style={{ display: "block", fontSize: 12, color: "var(--primary)", marginBottom: 4 }}>Secret Reference</label>
                        <select
                          value={activeReq.auth.secretRef}
                          onChange={(e) => {
                            if (activeReq.auth.type === "bearer") {
                              setActiveReq({ ...activeReq, auth: { ...activeReq.auth, secretRef: e.target.value } });
                              setIsDirty(true);
                            }
                          }}
                          style={{ width: 240, fontSize: 12, fontFamily: "var(--font-mono)" }}
                        >
                          {tree.secretNames.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    )}

                    {activeReq.auth.type === "basic" && (
                      <div style={{ display: "flex", gap: 10 }}>
                        <div>
                          <label style={{ display: "block", fontSize: 12, color: "var(--primary)", marginBottom: 4 }}>Username</label>
                          <input
                            value={activeReq.auth.username}
                            onChange={(e) => {
                              if (activeReq.auth.type === "basic") {
                                setActiveReq({ ...activeReq, auth: { ...activeReq.auth, username: e.target.value } });
                                setIsDirty(true);
                              }
                            }}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <label style={{ display: "block", fontSize: 12, color: "var(--primary)", marginBottom: 4 }}>Password Secret Ref</label>
                          <select
                            value={activeReq.auth.secretRef}
                            onChange={(e) => {
                              if (activeReq.auth.type === "basic") {
                                setActiveReq({ ...activeReq, auth: { ...activeReq.auth, secretRef: e.target.value } });
                                setIsDirty(true);
                              }
                            }}
                            style={{ fontSize: 12, fontFamily: "var(--font-mono)" }}
                          >
                            {tree.secretNames.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}

                    {activeReq.auth.type === "apiKey" && (
                      <div style={{ display: "flex", gap: 10 }}>
                        <div>
                          <label style={{ display: "block", fontSize: 12, color: "var(--primary)", marginBottom: 4 }}>Header Name</label>
                          <input
                            value={activeReq.auth.headerName}
                            onChange={(e) => {
                              if (activeReq.auth.type === "apiKey") {
                                setActiveReq({ ...activeReq, auth: { ...activeReq.auth, headerName: e.target.value } });
                                setIsDirty(true);
                              }
                            }}
                            style={{ fontSize: 12 }}
                          />
                        </div>
                        <div>
                          <label style={{ display: "block", fontSize: 12, color: "var(--primary)", marginBottom: 4 }}>Key Secret Ref</label>
                          <select
                            value={activeReq.auth.secretRef}
                            onChange={(e) => {
                              if (activeReq.auth.type === "apiKey") {
                                setActiveReq({ ...activeReq, auth: { ...activeReq.auth, secretRef: e.target.value } });
                                setIsDirty(true);
                              }
                            }}
                            style={{ fontSize: 12, fontFamily: "var(--font-mono)" }}
                          >
                            {tree.secretNames.map((s) => (
                              <option key={s} value={s}>{s}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* ASSERTIONS */}
                {berthTab === "assertions" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between" }}>
                      <span style={{ fontSize: 12, color: "var(--primary)" }}>Assertions (automated tests per request)</span>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          onClick={() => {
                            setActiveReq({
                              ...activeReq,
                              assertions: [...activeReq.assertions, { type: "status", op: "eq", value: 200 }],
                            });
                            setIsDirty(true);
                          }}
                          className="btn-secondary"
                          style={{ padding: "2px 6px", fontSize: 11 }}
                        >
                          + Status
                        </button>
                        <button
                          onClick={() => {
                            setActiveReq({
                              ...activeReq,
                              assertions: [...activeReq.assertions, { type: "latency", op: "lt", value: 1000 }],
                            });
                            setIsDirty(true);
                          }}
                          className="btn-secondary"
                          style={{ padding: "2px 6px", fontSize: 11 }}
                        >
                          + Latency
                        </button>
                        <button
                          onClick={() => {
                            setActiveReq({
                              ...activeReq,
                              assertions: [
                                ...activeReq.assertions,
                                { type: "jsonPath", path: "$.data", op: "exists" },
                              ],
                            });
                            setIsDirty(true);
                          }}
                          className="btn-secondary"
                          style={{ padding: "2px 6px", fontSize: 11 }}
                        >
                          + JSONPath
                        </button>
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                      {activeReq.assertions.map((a, idx) => (
                        <div key={idx} style={{ display: "flex", gap: 8, alignItems: "center", background: "var(--bg-subtle)", padding: 8, borderRadius: 4, border: "1px solid var(--border-dim)" }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: "var(--primary)", textTransform: "uppercase", width: 60 }}>
                            {a.type}
                          </span>

                          {a.type === "status" && (
                            <div style={{ display: "flex", gap: 6, alignItems: "center", flex: 1 }}>
                              <span>is</span>
                              <input
                                type="number"
                                value={a.value}
                                onChange={(e) => {
                                  const next = [...activeReq.assertions];
                                  next[idx] = { ...a, value: Number(e.target.value) };
                                  setActiveReq({ ...activeReq, assertions: next });
                                  setIsDirty(true);
                                }}
                                style={{ width: 70, fontSize: 11 }}
                              />
                            </div>
                          )}

                          {a.type === "latency" && (
                            <div style={{ display: "flex", gap: 6, alignItems: "center", flex: 1 }}>
                              <span>less than</span>
                              <input
                                type="number"
                                value={a.value}
                                onChange={(e) => {
                                  const next = [...activeReq.assertions];
                                  next[idx] = { ...a, value: Number(e.target.value) };
                                  setActiveReq({ ...activeReq, assertions: next });
                                  setIsDirty(true);
                                }}
                                style={{ width: 80, fontSize: 11 }}
                              />
                              <span>ms</span>
                            </div>
                          )}

                          {a.type === "jsonPath" && (
                            <div style={{ display: "flex", gap: 6, alignItems: "center", flex: 1 }}>
                              <input
                                placeholder="$.path"
                                value={a.path}
                                onChange={(e) => {
                                  const next = [...activeReq.assertions];
                                  next[idx] = { ...a, path: e.target.value };
                                  setActiveReq({ ...activeReq, assertions: next });
                                  setIsDirty(true);
                                }}
                                style={{ flex: 1, fontFamily: "var(--font-mono)", fontSize: 11 }}
                              />
                              <select
                                value={a.op}
                                onChange={(e) => {
                                  const next = [...activeReq.assertions];
                                  next[idx] = { ...a, op: e.target.value as "exists" | "eq" | "contains" | "type" };
                                  setActiveReq({ ...activeReq, assertions: next });
                                  setIsDirty(true);
                                }}
                                style={{ fontSize: 11 }}
                              >
                                <option value="exists">exists</option>
                                <option value="eq">equals</option>
                                <option value="contains">contains</option>
                                <option value="type">type is</option>
                              </select>
                              {a.op !== "exists" && (
                                <input
                                  placeholder="expected value"
                                  value={a.value || ""}
                                  onChange={(e) => {
                                    const next = [...activeReq.assertions];
                                    next[idx] = { ...a, value: e.target.value };
                                    setActiveReq({ ...activeReq, assertions: next });
                                    setIsDirty(true);
                                  }}
                                  style={{ flex: 1, fontSize: 11 }}
                                />
                              )}
                            </div>
                          )}

                          {a.type === "schema" && (
                            <div style={{ flex: 1, fontSize: 11, color: "var(--secondary)" }}>
                              Validates response against Response Schema tab
                            </div>
                          )}

                          <button
                            onClick={() => {
                              setActiveReq({ ...activeReq, assertions: activeReq.assertions.filter((_, i) => i !== idx) });
                              setIsDirty(true);
                            }}
                            style={{ color: "var(--status-fail)" }}
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* SCHEMA */}
                {berthTab === "schema" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ fontSize: 12, color: "var(--primary)" }}>
                      JSON Schema contract for validating response structure.
                    </div>
                    <textarea
                      rows={14}
                      value={activeReq.responseSchema ? JSON.stringify(activeReq.responseSchema, null, 2) : ""}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        if (!val) {
                          setActiveReq({ ...activeReq, responseSchema: null });
                          setIsDirty(true);
                          return;
                        }
                        try {
                          const parsed = JSON.parse(val);
                          setActiveReq({ ...activeReq, responseSchema: parsed });
                          setIsDirty(true);
                        } catch {
                          // Allow typing partial JSON
                        }
                      }}
                      placeholder={`{\n  "type": "object",\n  "properties": {\n    "id": { "type": "string" },\n    "status": { "type": "string" }\n  },\n  "required": ["id"]\n}`}
                      style={{ fontFamily: "var(--font-mono)", fontSize: 12, width: "100%", resize: "vertical" }}
                    />
                  </div>
                )}
              </div>
            </>
          ) : (
            <div style={{ margin: "auto", color: "var(--primary)", fontSize: 13, textAlign: "center" }}>
              Select a request from the Manifest on the left to begin editing.
            </div>
          )}
        </section>

        {/* PANE 3: LOGBOOK (Response & History & Redacted Evidence) */}
        <section
          style={{
            flex: 1.1,
            display: "flex",
            flexDirection: "column",
            background: "var(--bg-surface)",
            overflow: "hidden",
          }}
        >
          {/* Logbook Header Bar */}
          <div style={{ height: 48, borderBottom: "1px solid var(--border-dim)", display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0 14px", background: "var(--bg-subtle)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: "var(--primary)", textTransform: "uppercase" }}>
                LOGBOOK
              </span>
              {lastRun?.status !== undefined && lastRun.status !== null && (
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 11,
                      fontWeight: 700,
                      padding: "2px 6px",
                      borderRadius: 3,
                      background: lastRun.status < 400 ? "rgba(212, 255, 36, 0.15)" : "rgba(255, 92, 92, 0.15)",
                      color: lastRun.status < 400 ? "var(--secondary)" : "var(--status-fail)",
                    }}
                  >
                    {lastRun.status}
                  </span>
                  <span style={{ fontSize: 11, color: "var(--primary)", fontFamily: "var(--font-mono)" }}>
                    {lastRun.durationMs}ms
                  </span>
                </div>
              )}
            </div>

            {/* Logbook Tabs */}
            <div style={{ display: "flex", gap: 4 }}>
              {[
                { id: "response", label: "Response" },
                { id: "evidence", label: "Evidence (Redacted)" },
                { id: "assertions", label: `Tests (${lastRun?.assertionResults.length || 0})` },
                { id: "history", label: "History" },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setLogbookTab(t.id as typeof logbookTab)}
                  style={{
                    padding: "4px 8px",
                    fontSize: 11,
                    borderRadius: 3,
                    background: logbookTab === t.id ? "var(--bg-elevated)" : "transparent",
                    color: logbookTab === t.id ? "var(--secondary)" : "var(--primary)",
                    border: logbookTab === t.id ? "1px solid var(--border-bright)" : "1px solid transparent",
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Logbook Content Area */}
          <div style={{ flex: 1, overflowY: "auto", padding: 14 }}>
            {/* RESPONSE TAB */}
            {logbookTab === "response" && (
              <div>
                {lastRun ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {lastRun.errorClass && (
                      <div role="alert" style={{ background: "rgba(255, 92, 92, 0.15)", border: "1px solid rgba(255, 92, 92, 0.4)", color: "#ff8080", padding: "10px 12px", borderRadius: 4, fontSize: 12 }}>
                        <strong>{lastRun.errorClass}:</strong> {lastRun.errorMessage}
                      </div>
                    )}

                    {lastRun.evidence.response ? (
                      <>
                        <div>
                          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--primary)" }}>Response Body</span>
                          <pre style={{ marginTop: 6, maxHeight: 380 }}>
                            {lastRun.evidence.response.body}
                          </pre>
                        </div>

                        <div>
                          <span style={{ fontSize: 11, fontWeight: 600, color: "var(--primary)" }}>Response Headers</span>
                          <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 4 }}>
                            {lastRun.evidence.response.headers.map(([k, v], i) => (
                              <div key={i} style={{ display: "flex", fontSize: 11, fontFamily: "var(--font-mono)" }}>
                                <span style={{ color: "var(--primary)", width: 180 }}>{k}:</span>
                                <span style={{ color: "var(--primary-bright)", flex: 1 }}>{v}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div style={{ color: "var(--primary)", fontSize: 12 }}>No response received.</div>
                    )}
                  </div>
                ) : (
                  <div style={{ padding: 40, textAlign: "center", color: "var(--primary)", fontSize: 12 }}>
                    Press <strong>Send</strong> (or Cmd/Ctrl + Enter) to execute this request and view response logs.
                  </div>
                )}
              </div>
            )}

            {/* REDACTED EVIDENCE TAB */}
            {logbookTab === "evidence" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {lastRun ? (
                  <>
                    <div style={{ fontSize: 12, color: "var(--highlight)", background: "rgba(232, 210, 181, 0.1)", border: "1px solid rgba(232, 210, 181, 0.2)", padding: "8px 12px", borderRadius: 4 }}>
                      🔒 <strong>Immutable Evidence:</strong> All auth tokens, secrets, and sensitive query strings are masked with <code style={{ color: "var(--secondary)" }}>•••[redacted]</code> before storage.
                    </div>

                    <div>
                      <span style={{ fontSize: 11, fontWeight: 600, color: "var(--primary)" }}>Request Dispatched</span>
                      <pre style={{ marginTop: 6 }}>
                        {`${lastRun.evidence.request.method} ${lastRun.evidence.request.url}\n` +
                          lastRun.evidence.request.headers.map(([k, v]) => `${k}: ${v}`).join("\n") +
                          (lastRun.evidence.request.body ? `\n\n${lastRun.evidence.request.body}` : "")}
                      </pre>
                    </div>

                    {lastRun.evidence.response && (
                      <div>
                        <span style={{ fontSize: 11, fontWeight: 600, color: "var(--primary)" }}>Response Recorded</span>
                        <pre style={{ marginTop: 6 }}>
                          {`HTTP ${lastRun.evidence.response.status} ${lastRun.evidence.response.statusText}\n` +
                            lastRun.evidence.response.headers.map(([k, v]) => `${k}: ${v}`).join("\n") +
                            `\n\n${lastRun.evidence.response.body}`}
                        </pre>
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ padding: 40, textAlign: "center", color: "var(--primary)", fontSize: 12 }}>
                    No execution evidence yet. Run a request to inspect redacted evidence.
                  </div>
                )}
              </div>
            )}

            {/* ASSERTIONS TAB */}
            {logbookTab === "assertions" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {lastRun?.assertionResults && lastRun.assertionResults.length > 0 ? (
                  lastRun.assertionResults.map((a, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "8px 12px",
                        borderRadius: 4,
                        background: a.passed ? "rgba(212, 255, 36, 0.08)" : "rgba(255, 92, 92, 0.08)",
                        border: `1px solid ${a.passed ? "rgba(212, 255, 36, 0.3)" : "rgba(255, 92, 92, 0.3)"}`,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ fontSize: 14 }}>{a.passed ? "✓" : "✗"}</span>
                        <span style={{ fontSize: 12, fontWeight: 600, color: a.passed ? "var(--secondary)" : "var(--status-fail)" }}>
                          {a.label}
                        </span>
                      </div>
                      <span style={{ fontSize: 11, color: "var(--primary-bright)", fontFamily: "var(--font-mono)" }}>
                        {a.message}
                      </span>
                    </div>
                  ))
                ) : (
                  <div style={{ padding: 40, textAlign: "center", color: "var(--primary)", fontSize: 12 }}>
                    No assertions configured or evaluated on this run.
                  </div>
                )}
              </div>
            )}

            {/* HISTORY TAB & SPARKLINE */}
            {logbookTab === "history" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {history && history.points.length > 0 ? (
                  <>
                    {/* Metrics Overview */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                      <div style={{ background: "var(--bg-subtle)", padding: 8, borderRadius: 4, border: "1px solid var(--border-dim)" }}>
                        <div style={{ fontSize: 10, color: "var(--primary)", textTransform: "uppercase" }}>Pass Rate</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--secondary)", marginTop: 2 }}>
                          {history.stats.passRate !== null ? `${Math.round(history.stats.passRate * 100)}%` : "N/A"}
                        </div>
                      </div>
                      <div style={{ background: "var(--bg-subtle)", padding: 8, borderRadius: 4, border: "1px solid var(--border-dim)" }}>
                        <div style={{ fontSize: 10, color: "var(--primary)", textTransform: "uppercase" }}>p50 Latency</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--primary-bright)", marginTop: 2 }}>
                          {history.stats.p50 !== null ? `${history.stats.p50}ms` : "N/A"}
                        </div>
                      </div>
                      <div style={{ background: "var(--bg-subtle)", padding: 8, borderRadius: 4, border: "1px solid var(--border-dim)" }}>
                        <div style={{ fontSize: 10, color: "var(--primary)", textTransform: "uppercase" }}>p95 Latency</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--primary-bright)", marginTop: 2 }}>
                          {history.stats.p95 !== null ? `${history.stats.p95}ms` : "N/A"}
                        </div>
                      </div>
                      <div style={{ background: "var(--bg-subtle)", padding: 8, borderRadius: 4, border: "1px solid var(--border-dim)" }}>
                        <div style={{ fontSize: 10, color: "var(--primary)", textTransform: "uppercase" }}>Total Runs</div>
                        <div style={{ fontSize: 16, fontWeight: 700, color: "var(--primary-bright)", marginTop: 2 }}>
                          {history.stats.count}
                        </div>
                      </div>
                    </div>

                    {/* Latency History Sparkline */}
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 600, color: "var(--primary)", marginBottom: 6 }}>
                        Latency History (Recent Runs)
                      </div>
                      <div style={{ height: 60, display: "flex", alignItems: "flex-end", gap: 3, background: "var(--bg-subtle)", padding: "8px 6px", borderRadius: 4, border: "1px solid var(--border-dim)" }}>
                        {history.points.slice().reverse().map((pt, i) => {
                          const max = history.stats.max || 100;
                          const heightPct = Math.min(100, Math.max(10, (pt.durationMs / max) * 100));
                          return (
                            <div
                              key={i}
                              title={`${pt.status || pt.errorClass}: ${pt.durationMs}ms (${new Date(pt.createdAt).toLocaleTimeString()})`}
                              style={{
                                flex: 1,
                                height: `${heightPct}%`,
                                background: pt.ok ? "var(--secondary)" : "var(--status-fail)",
                                borderRadius: "2px 2px 0 0",
                              }}
                            />
                          );
                        })}
                      </div>
                    </div>

                    {/* Historical List */}
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 600, color: "var(--primary)", marginBottom: 6 }}>
                        Execution Log
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        {history.points.map((pt, i) => (
                          <div
                            key={i}
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: 11,
                              padding: "4px 8px",
                              background: "var(--bg-subtle)",
                              borderRadius: 3,
                              border: "1px solid var(--border-dim)",
                            }}
                          >
                            <span style={{ fontFamily: "var(--font-mono)", color: pt.ok ? "var(--secondary)" : "var(--status-fail)" }}>
                              {pt.status ? `HTTP ${pt.status}` : pt.errorClass}
                            </span>
                            <span style={{ fontFamily: "var(--font-mono)", color: "var(--primary-bright)" }}>
                              {pt.durationMs}ms
                            </span>
                            <span style={{ color: "var(--primary)" }}>
                              {new Date(pt.createdAt).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <div style={{ padding: 40, textAlign: "center", color: "var(--primary)", fontSize: 12 }}>
                    {loadingHistory ? "Loading history..." : "No historical runs recorded for this request yet."}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* MODALS */}
      <EnvironmentsModal
        workspaceId={workspace.id}
        isOpen={isEnvModalOpen}
        onClose={() => setIsEnvModalOpen(false)}
        onEnvironmentChanged={refreshTree}
      />
      <SecretsModal
        workspaceId={workspace.id}
        isOpen={isSecretsModalOpen}
        onClose={() => setIsSecretsModalOpen(false)}
        onSecretsChanged={refreshTree}
      />
      <OpenApiImportModal
        workspaceId={workspace.id}
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImportComplete={refreshTree}
      />
      <OpenApiExportModal
        workspaceId={workspace.id}
        collections={tree.collections.map((c) => ({ id: c.id, name: c.name }))}
        environments={tree.environments}
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
      />
      <MembersModal
        workspaceId={workspace.id}
        userRole={tree.role}
        isOpen={isMembersModalOpen}
        onClose={() => setIsMembersModalOpen(false)}
      />
    </div>
  );
}
