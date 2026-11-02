"use client";

import { useState } from "react";

export default function OpenApiImportModal({
  workspaceId,
  isOpen,
  onClose,
  onImportComplete,
}: {
  workspaceId: string;
  isOpen: boolean;
  onClose: () => void;
  onImportComplete: () => void;
}) {
  const [collectionName, setCollectionName] = useState("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [success, setSuccess] = useState<string | null>(null);

  const handleImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setWarnings([]);
    setSuccess(null);
    setLoading(true);

    try {
      const res = await fetch(`/api/workspaces/${workspaceId}/import`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          collectionName: collectionName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || "Import failed");

      setSuccess(`Successfully imported "${data.data.collection.name}" with ${data.data.count} requests.`);
      if (data.data.warnings?.length) {
        setWarnings(data.data.warnings);
      }
      onImportComplete();
    } catch (err: unknown) {
      if (err instanceof Error) setError(err.message);
      else setError("Import failed");
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setText(String(event.target?.result || ""));
    };
    reader.readAsText(file);
  };

  if (!isOpen) return null;

  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(3, 4, 7, 0.8)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, backdropFilter: "blur(2px)" }}>
      <div style={{ background: "var(--bg-surface)", border: "1px solid var(--border-bright)", borderRadius: 8, width: 680, maxWidth: "90vw", maxHeight: "85vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <header style={{ padding: "14px 20px", borderBottom: "1px solid var(--border-dim)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ fontSize: 16, color: "var(--primary-bright)", fontWeight: 600 }}>Import OpenAPI Specification</h2>
          <button onClick={onClose} className="btn-secondary" style={{ padding: "4px 8px", fontSize: 12 }}>✕</button>
        </header>

        <form onSubmit={handleImport} style={{ padding: 20, flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 14 }}>
          {error && (
            <div role="alert" style={{ background: "rgba(255, 92, 92, 0.15)", border: "1px solid rgba(255, 92, 92, 0.4)", color: "#ff8080", padding: "8px 12px", borderRadius: 4, fontSize: 12 }}>
              {error}
            </div>
          )}

          {success && (
            <div style={{ background: "rgba(212, 255, 36, 0.15)", border: "1px solid rgba(212, 255, 36, 0.4)", color: "var(--secondary)", padding: "8px 12px", borderRadius: 4, fontSize: 12 }}>
              {success}
            </div>
          )}

          {warnings.length > 0 && (
            <div style={{ background: "rgba(232, 210, 181, 0.15)", border: "1px solid rgba(232, 210, 181, 0.4)", color: "var(--highlight)", padding: "8px 12px", borderRadius: 4, fontSize: 12 }}>
              <strong>Import notices:</strong>
              <ul style={{ paddingLeft: 18, marginTop: 4 }}>
                {warnings.map((w, idx) => (
                  <li key={idx}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <label htmlFor="import-collection-name" style={{ display: "block", fontSize: 12, color: "var(--primary)", marginBottom: 4 }}>Collection Name (Optional)</label>
            <input
              id="import-collection-name"
              placeholder="Defaults to OpenAPI title"
              value={collectionName}
              onChange={(e) => setCollectionName(e.target.value)}
              style={{ width: "100%", fontSize: 13 }}
            />
          </div>

          <div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
              <label htmlFor="import-spec-text" style={{ fontSize: 12, color: "var(--primary)" }}>OpenAPI Spec (YAML or JSON, version 3.0 or 3.1)</label>
              <input type="file" accept=".yaml,.yml,.json" onChange={handleFileUpload} style={{ fontSize: 11 }} />
            </div>
            <textarea
              id="import-spec-text"
              rows={12}
              placeholder={`openapi: 3.1.0\ninfo:\n  title: My Service API\n  version: 1.0.0\npaths:\n  /users:\n    get:\n      summary: List users\n      responses:\n        '200':\n          description: OK`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              required
              style={{ width: "100%", fontFamily: "var(--font-mono)", fontSize: 12, resize: "vertical" }}
            />
          </div>

          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 8 }}>
            <button type="button" onClick={onClose} className="btn-secondary" style={{ fontSize: 12 }}>Cancel</button>
            <button type="submit" disabled={loading || !text.trim()} className="btn-primary" style={{ fontSize: 12, padding: "6px 16px" }}>
              {loading ? "Importing..." : "Import Collection"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
