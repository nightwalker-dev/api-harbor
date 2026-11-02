"use client";

import { useState } from "react";

interface CollectionRef {
  id: string;
  name: string;
}

interface EnvironmentRef {
  id: string;
  name: string;
}

export default function OpenApiExportModal({
  workspaceId,
  collections,
  environments,
  isOpen,
  onClose,
}: {
  workspaceId: string;
  collections: CollectionRef[];
  environments: EnvironmentRef[];
  isOpen: boolean;
  onClose: () => void;
}) {
  const [collectionId, setCollectionId] = useState(collections[0]?.id || "");
  const [environmentId, setEnvironmentId] = useState("");
  const [format, setFormat] = useState<"yaml" | "json">("yaml");

  if (!isOpen) return null;

  const handleDownload = () => {
    const params = new URLSearchParams();
    params.set("collectionId", collectionId);
    params.set("format", format);
    if (environmentId) params.set("environmentId", environmentId);

    window.open(`/api/workspaces/${workspaceId}/export?${params.toString()}`, "_blank");
    onClose();
  };

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(3, 4, 7, 0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, backdropFilter: "blur(2px)" }}>
      <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border-bright)", borderRadius: 8, width: 480, maxWidth: "90vw", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <header style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-dim)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontSize: 16, color: "var(--primary-bright)", fontWeight: 600 }}>Export Collection to OpenAPI 3.1</h2>
          <button onClick={onClose} className="btn-secondary" style={{ padding: "4px 8px", fontSize: 12 }}>✕</button>
        </header>

        <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <label htmlFor="export-collection-select" style={{ display: "block", fontSize: 12, color: "var(--primary)", marginBottom: 4 }}>Select Collection</label>
            <select
              id="export-collection-select"
              value={collectionId}
              onChange={(e) => setCollectionId(e.target.value)}
              style={{ width: "100%", fontSize: 13 }}
            >
              {collections.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="export-env-select" style={{ display: "block", fontSize: 12, color: "var(--primary)", marginBottom: 4 }}>Target Environment (for baseUrl server)</label>
            <select
              id="export-env-select"
              value={environmentId}
              onChange={(e) => setEnvironmentId(e.target.value)}
              style={{ width: "100%", fontSize: 13 }}
            >
              <option value="">Default (none)</option>
              {environments.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="export-format-select" style={{ display: "block", fontSize: 12, color: "var(--primary)", marginBottom: 4 }}>Format</label>
            <select
              id="export-format-select"
              value={format}
              onChange={(e) => setFormat(e.target.value as "yaml" | "json")}
              style={{ width: "100%", fontSize: 13 }}
            >
              <option value="yaml">YAML</option>
              <option value="json">JSON</option>
            </select>
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 12 }}>
            <button onClick={onClose} className="btn-secondary" style={{ fontSize: 12 }}>Cancel</button>
            <button onClick={handleDownload} disabled={!collectionId} className="btn-primary" style={{ fontSize: 12, padding: "6px 16px" }}>
              Download Spec
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
