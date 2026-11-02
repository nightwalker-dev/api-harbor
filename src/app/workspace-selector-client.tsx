"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AnchorIcon, PlusIcon, FlaskIcon, LayersIcon, ArrowRightIcon, ShieldLockIcon, MailIcon } from "./components/icons";

interface CapturedEmail {
  id: string;
  to_email?: string;
  toEmail?: string;
  subject: string;
  body_text?: string;
  bodyText?: string;
  code?: string;
  created_at?: string;
  createdAt?: string;
}

export default function WorkspaceSelectorClient({ userEmail }: { userEmail: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMailModal, setShowMailModal] = useState(false);
  const [capturedEmails, setCapturedEmails] = useState<CapturedEmail[]>([]);
  const [loadingMail, setLoadingMail] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError(null);
    setCreating(true);
    try {
      const res = await fetch("/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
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

  const fetchCapturedMail = async () => {
    setLoadingMail(true);
    try {
      const res = await fetch("/api/dev/inbox");
      const data = await res.json();
      if (res.ok && data.data?.emails) {
        setCapturedEmails(data.data.emails);
      }
    } catch {
      // ignore
    } finally {
      setLoadingMail(false);
    }
  };

  const openMailInspector = () => {
    setShowMailModal(true);
    fetchCapturedMail();
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "#030407", color: "#A5A79B" }}>
      {/* Top Tactical Navbar */}
      <header
        style={{
          padding: "14px 24px",
          borderBottom: "1px solid #222736",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          background: "rgba(10, 13, 20, 0.8)",
          backdropFilter: "blur(8px)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div
            style={{
              width: 32,
              height: 32,
              borderRadius: 6,
              background: "rgba(21, 88, 201, 0.2)",
              border: "1px solid rgba(21, 88, 201, 0.5)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "#3a7cf0",
            }}
          >
            <AnchorIcon width={18} height={18} />
          </div>
          <div>
            <div style={{ fontWeight: 800, fontSize: 13, letterSpacing: 1.2, color: "#d4d6cd", fontFamily: "var(--font-mono)" }}>
              API HARBOR
            </div>
            <div style={{ fontSize: 10, color: "#D4FF24", letterSpacing: 0.8, textTransform: "uppercase" }}>
              Workstation Dispatch
            </div>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          {/* Mail Capture trigger button */}
          <button
            onClick={openMailInspector}
            className="btn-secondary"
            style={{
              fontSize: 11,
              padding: "5px 10px",
              gap: 6,
              background: "rgba(21, 88, 201, 0.15)",
              border: "1px solid rgba(21, 88, 201, 0.4)",
              color: "#3a7cf0",
            }}
          >
            <MailIcon width={13} height={13} />
            <span>Mail Capture Interceptor</span>
          </button>

          <div
            style={{
              fontSize: 12,
              color: "#A5A79B",
              fontFamily: "var(--font-mono)",
              background: "#121620",
              padding: "4px 10px",
              borderRadius: 4,
              border: "1px solid #222736",
            }}
          >
            {userEmail}
          </div>

          <button onClick={handleLogout} className="btn-secondary" style={{ padding: "4px 10px", fontSize: 11 }}>
            Sign out
          </button>
        </div>
      </header>

      {/* Main Workspace Provisioning View */}
      <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "40px 20px" }}>
        <div
          style={{
            maxWidth: 520,
            width: "100%",
            background: "#0a0d14",
            border: "1px solid #222736",
            borderRadius: 10,
            padding: "36px 32px",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.6)",
          }}
        >
          {/* Section Marker */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
            <span
              style={{
                fontFamily: "var(--font-mono)",
                fontSize: 10,
                color: "#D4FF24",
                background: "rgba(212, 255, 36, 0.1)",
                border: "1px solid rgba(212, 255, 36, 0.3)",
                padding: "2px 8px",
                borderRadius: 4,
                letterSpacing: 1,
              }}
            >
              INITIALIZE BERTH
            </span>
            <div style={{ flex: 1, height: 1, background: "#222736" }} />
          </div>

          <h1
            style={{
              fontSize: 22,
              fontWeight: 700,
              color: "#d4d6cd",
              marginBottom: 8,
              letterSpacing: -0.2,
            }}
          >
            Create Your First Workspace
          </h1>

          <p style={{ color: "#A5A79B", fontSize: 13, lineHeight: 1.6, marginBottom: 28 }}>
            Workspaces provide cryptographic isolation for your request collections, multi-tier environments, AES-256-GCM encrypted secrets, and contract regression evidence.
          </p>

          {error && (
            <div
              role="alert"
              style={{
                background: "rgba(255, 92, 92, 0.12)",
                border: "1px solid rgba(255, 92, 92, 0.4)",
                color: "#ff8080",
                padding: "10px 14px",
                borderRadius: 6,
                marginBottom: 20,
                fontSize: 13,
                display: "flex",
                alignItems: "center",
                gap: 8,
              }}
            >
              <span>⚠</span>
              <span>{error}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleCreate} style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div>
              <label
                htmlFor="ws-name"
                style={{
                  display: "block",
                  fontSize: 12,
                  marginBottom: 8,
                  fontWeight: 600,
                  color: "#d4d6cd",
                  fontFamily: "var(--font-mono)",
                  textTransform: "uppercase",
                  letterSpacing: 0.5,
                }}
              >
                Workspace Identifier
              </label>
              <div style={{ position: "relative" }}>
                <input
                  id="ws-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Payments Engine, Mobile Gateway, Core API"
                  required
                  autoFocus
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    background: "#121620",
                    border: "1px solid #222736",
                    borderRadius: 6,
                    color: "#d4d6cd",
                    fontSize: 14,
                    transition: "border-color 0.2s, box-shadow 0.2s",
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = "#1558C9";
                    e.currentTarget.style.boxShadow = "0 0 0 2px rgba(21, 88, 201, 0.35)";
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = "#222736";
                    e.currentTarget.style.boxShadow = "none";
                  }}
                />
              </div>
            </div>

            {/* Acid Lime Tactile Action Button */}
            <button
              type="submit"
              disabled={creating || !name.trim()}
              style={{
                background: name.trim() ? "#D4FF24" : "#1a1f2c",
                color: name.trim() ? "#030407" : "#555d73",
                fontWeight: 700,
                fontSize: 13,
                letterSpacing: 0.5,
                padding: "12px 18px",
                borderRadius: 6,
                border: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                cursor: name.trim() && !creating ? "pointer" : "not-allowed",
                transition: "all 0.15s ease",
                boxShadow: name.trim() ? "0 4px 14px rgba(212, 255, 36, 0.25)" : "none",
              }}
            >
              <PlusIcon width={15} height={15} />
              <span>{creating ? "Provisioning..." : "Create Workspace"}</span>
              <ArrowRightIcon width={14} height={14} />
            </button>
          </form>

          {/* Editorial Divider */}
          <div style={{ margin: "28px 0", display: "flex", alignItems: "center", gap: 12 }}>
            <div style={{ flex: 1, height: 1, background: "#222736" }} />
            <span
              style={{
                fontSize: 10,
                color: "#A5A79B",
                fontFamily: "var(--font-mono)",
                textTransform: "uppercase",
                letterSpacing: 1.5,
              }}
            >
              Or Pre-populate With Test Bed
            </span>
            <div style={{ flex: 1, height: 1, background: "#222736" }} />
          </div>

          {/* Seed Synthetic Demo Card */}
          <div
            style={{
              background: "#121620",
              border: "1px solid #222736",
              borderRadius: 8,
              padding: 16,
              transition: "border-color 0.2s ease",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, marginBottom: 12 }}>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 6,
                  background: "rgba(232, 210, 181, 0.15)",
                  border: "1px solid rgba(232, 210, 181, 0.3)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#E8D2B5",
                  flexShrink: 0,
                }}
              >
                <FlaskIcon width={16} height={16} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#d4d6cd" }}>Synthetic Demo Berth</span>
                  <span
                    style={{
                      fontSize: 9,
                      color: "#E8D2B5",
                      background: "rgba(232, 210, 181, 0.15)",
                      padding: "1px 6px",
                      borderRadius: 4,
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    READY-TO-TEST
                  </span>
                </div>
                <p style={{ fontSize: 12, color: "#A5A79B", lineHeight: 1.4 }}>
                  Instantly spins up an isolated sandbox seeded with Petstore OpenAPI, auth references, multi-stage environments, and latency history sparklines.
                </p>
              </div>
            </div>

            <button
              onClick={handleSeedDemo}
              disabled={seeding}
              className="btn-secondary"
              style={{
                width: "100%",
                padding: "10px 14px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                fontSize: 12,
                fontWeight: 600,
                color: "#E8D2B5",
                borderColor: "rgba(232, 210, 181, 0.3)",
                background: "rgba(232, 210, 181, 0.05)",
              }}
            >
              <LayersIcon width={14} height={14} />
              <span>{seeding ? "Configuring Sandbox..." : "Seed Synthetic Demo Workspace"}</span>
            </button>
          </div>

          {/* Security Footprint Badge */}
          <div
            style={{
              marginTop: 24,
              paddingTop: 16,
              borderTop: "1px solid #1a1f2c",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              fontSize: 11,
              color: "#555d73",
              fontFamily: "var(--font-mono)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <ShieldLockIcon width={13} height={13} style={{ color: "#3a7cf0" }} />
              <span>AES-256-GCM Vault</span>
            </div>
            <span>•</span>
            <span>RLS Enforced</span>
            <span>•</span>
            <span>SSRF Socket Guard</span>
          </div>
        </div>
      </main>

      {/* Local Mail Capture Inspector Modal */}
      {showMailModal && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(3, 4, 7, 0.85)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            zIndex: 1000,
          }}
        >
          <div
            style={{
              maxWidth: 680,
              width: "100%",
              maxHeight: "80vh",
              background: "#0a0d14",
              border: "1px solid #222736",
              borderRadius: 10,
              display: "flex",
              flexDirection: "column",
              boxShadow: "0 24px 48px rgba(0, 0, 0, 0.8)",
            }}
          >
            <div
              style={{
                padding: "16px 20px",
                borderBottom: "1px solid #222736",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <MailIcon width={16} height={16} style={{ color: "#3a7cf0" }} />
                <span style={{ fontWeight: 700, fontSize: 13, color: "#d4d6cd", fontFamily: "var(--font-mono)" }}>
                  LOCAL MAIL CAPTURE INTERCEPTOR (MAILHOG/INBUCKET EMULATOR)
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button
                  onClick={fetchCapturedMail}
                  disabled={loadingMail}
                  className="btn-secondary"
                  style={{ fontSize: 11, padding: "3px 8px" }}
                >
                  {loadingMail ? "Refreshing..." : "↻ Refresh"}
                </button>
                <button
                  onClick={() => setShowMailModal(false)}
                  style={{ background: "transparent", border: "none", color: "#A5A79B", cursor: "pointer", fontSize: 16 }}
                >
                  ✕
                </button>
              </div>
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: 20 }}>
              <p style={{ fontSize: 12, color: "#A5A79B", marginBottom: 16 }}>
                All outbound emails (authentication OTPs, MCP alerts, notifications) are intercepted locally before socket dispatch. Inspect captured messages below:
              </p>

              {capturedEmails.length === 0 ? (
                <div
                  style={{
                    padding: "32px 16px",
                    textAlign: "center",
                    background: "#121620",
                    borderRadius: 6,
                    border: "1px dashed #222736",
                    fontSize: 12,
                    color: "#555d73",
                  }}
                >
                  No intercepted messages found in local capture store.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {capturedEmails.map((email) => (
                    <div
                      key={email.id}
                      style={{
                        background: "#121620",
                        border: "1px solid #222736",
                        borderRadius: 6,
                        padding: 14,
                        fontSize: 12,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                        <span style={{ fontWeight: 600, color: "#d4d6cd" }}>{email.subject}</span>
                        <span style={{ fontSize: 10, color: "#555d73", fontFamily: "var(--font-mono)" }}>
                          {email.createdAt || email.created_at ? new Date(email.createdAt || email.created_at!).toLocaleTimeString() : ""}
                        </span>
                      </div>
                      <div style={{ color: "#3a7cf0", fontSize: 11, marginBottom: 8, fontFamily: "var(--font-mono)" }}>
                        To: {email.toEmail || email.to_email || "unknown"}
                      </div>
                      {email.code && (
                        <div
                          style={{
                            display: "inline-block",
                            background: "rgba(212, 255, 36, 0.15)",
                            border: "1px solid rgba(212, 255, 36, 0.4)",
                            color: "#D4FF24",
                            fontFamily: "var(--font-mono)",
                            fontWeight: 700,
                            fontSize: 13,
                            padding: "3px 8px",
                            borderRadius: 4,
                            marginBottom: 8,
                          }}
                        >
                          OTP: {email.code}
                        </div>
                      )}
                      <pre
                        style={{
                          whiteSpace: "pre-wrap",
                          fontSize: 11,
                          color: "#A5A79B",
                          fontFamily: "var(--font-mono)",
                          background: "#0a0d14",
                          padding: 10,
                          borderRadius: 4,
                          border: "1px solid #1a1f2c",
                          margin: 0,
                        }}
                      >
                        {email.body_text}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
