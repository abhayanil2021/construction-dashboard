import { useState } from "react";
import { useNavigate } from "react-router-dom";
import API_BASE from "../config/api";

export default function AdminDashboard() {
  const navigate = useNavigate();

  const [resetEnabled, setResetEnabled] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleLogout = () => {
    sessionStorage.clear();
    navigate("/login");
  };

  const handleResetData = async () => {
    if (!resetEnabled || resetting) return;

    const confirmation = window.prompt(
      "DANGER: This will permanently delete company transaction data.\n\nType RESET to continue:"
    );

    if (confirmation !== "RESET") {
      alert("Reset cancelled. Confirmation did not match.");
      return;
    }

    const finalConfirm = window.confirm(
      "FINAL CONFIRMATION\n\n" +
      "Projects, Work Orders, daily progress, RA Bills, " +
      "material records and related transaction data will be deleted.\n\n" +
      "Are you absolutely sure?"
    );

    if (!finalConfirm) return;

    try {
      setResetting(true);

      const response = await fetch(
        `${API_BASE}/admin/reset-company-data`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sessionStorage.getItem("token") || ""}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.detail || "Failed to reset company data."
        );
      }

      alert(
        data.message ||
        "Company data has been reset successfully."
      );

      setResetEnabled(false);
    } catch (error) {
      console.error("Reset error:", error);
      alert(error.message || "Failed to reset company data.");
    } finally {
      setResetting(false);
    }
  };

  const cardStyle = {
    background: "#ffffff",
    border: "1px solid #e2e8f0",
    borderRadius: "16px",
    padding: "26px",
    boxShadow: "0 4px 12px rgba(0,0,0,0.04)",
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f1f5f9",
        fontFamily: "Inter, sans-serif",
      }}
    >
      {/* Header */}
      <header
        style={{
          background: "#0f172a",
          minHeight: "80px",
          display: "flex",
          alignItems: "center",
          padding: "0 40px",
          color: "white",
        }}
      >
        <div
          style={{
            width: "44px",
            height: "44px",
            borderRadius: "8px",
            background: "#2563eb",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginRight: "16px",
            fontSize: "22px",
          }}
        >
          🏗️
        </div>

        <div>
          <div style={{ fontSize: "20px", fontWeight: 700 }}>
            Srusti Engineers
          </div>

          <div
            style={{
              fontSize: "12px",
              color: "#94a3b8",
              letterSpacing: "0.08em",
            }}
          >
            DAILY PROGRESS DASHBOARD
          </div>
        </div>
      </header>

      {/* Dashboard */}
      <main
        style={{
          maxWidth: "1200px",
          margin: "0 auto",
          padding: "40px 32px",
        }}
      >
        <h1
          style={{
            color: "#0f172a",
            fontSize: "30px",
            margin: "0 0 8px",
          }}
        >
          Admin Dashboard
        </h1>

        <p style={{ color: "#64748b", marginBottom: "30px" }}>
          Manage your company administration and system settings.
        </p>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))",
            gap: "24px",
            alignItems: "start",
          }}
        >

        <section style={{ ...cardStyle, minHeight: "250px"}}>
          <div style={{ 
            fontSize: "12px",
            fontWeight: 800,
            color: "#64748b",
            textTransform: "uppercase",
            marginBottom: "10px" }}
          >
            Analytics Module
          </div>

          <h3 style={{ margin: "0 0 12px", color: "#0f172a", fontSize: "23px" }}>
            Material Flow &amp; Usage
          </h3>

          <p style={{ color: "#64748b", lineHeight: 1.6 }}>
            Track assigned materials, linked BOQ items, work-orders and daily site consumption.
          </p>

          <button
          type = 'button'
          onClick={() => navigate("/admin/material-flow")}
          style={{
            background: "#2563eb",
            color: "white",
            border: "none",
            borderRadius: "8px",
            padding: "12px 22px",
            fontWeight: 700,
            cursor: "pointer",
          }}
          >
            View Material Flow
          </button>
        </section>
        
          <section style={{ ...cardStyle, minHeight: "250px"}}>
            <div
              style={{
                fontSize: "12px",
                fontWeight: 800,
                color: "#64748b",
                textTransform: "uppercase",
                marginBottom: "10px",
              }}
            >
              Session
            </div>

            <h3
              style={{
                margin: "0 0 12px",
                color: "#0f172a",
                fontSize: "23px",
              }}
            >
              Logout
            </h3>

            <p style={{ color: "#64748b", lineHeight: 1.6 }}>
              Securely sign out of the company management system.
            </p>

            <button
              onClick={handleLogout}
              style={{
                background: "#dc2626",
                color: "white",
                border: "none",
                borderRadius: "8px",
                padding: "12px 22px",
                fontWeight: 700,
                cursor: "pointer",
                marginTop: "27px",
              }}
            >
              Logout
            </button>
          </section>

         
          <section
            style={{
              ...cardStyle,
              border: "1px solid #fecaca",
            }}
          >
            <div
              style={{
                fontSize: "12px",
                fontWeight: 700,
                color: "#dc2626",
                textTransform: "uppercase",
                marginBottom: "10px",
              }}
            >
              Danger Zone
            </div>

            <h3
              style={{
                margin: "0 0 12px",
                color: "#991b1b",
                fontSize: "23px",
              }}
            >
              Reset Company Data
            </h3>

            <p style={{ color: "#64748b", lineHeight: 1.6 }}>
              Clear company transaction records and start fresh.
              This action cannot be undone.
            </p>

            
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                background: "#fff7ed",
                border: "1px solid #fed7aa",
                borderRadius: "10px",
                padding: "15px",
                margin: "22px 0",
                gap: "12px",
              }}
            >
              <div>
                <div
                  style={{
                    fontWeight: 700,
                    color: "#7c2d12",
                  }}
                >
                  Enable reset controls
                </div>

                <div
                  style={{
                    fontSize: "12px",
                    color: "#9a3412",
                    marginTop: "4px",
                  }}
                >
                  Turn on to unlock the reset button.
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={resetEnabled}
                onClick={() => setResetEnabled((previous) => !previous)}
                disabled={resetting}
                style={{
                  width: "54px",
                  height: "30px",
                  borderRadius: "30px",
                  border: "none",
                  padding: "3px",
                  background: resetEnabled ? "#dc2626" : "#cbd5e1",
                  cursor: resetting ? "not-allowed" : "pointer",
                  transition: "background 0.2s",
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    display: "block",
                    width: "24px",
                    height: "24px",
                    borderRadius: "50%",
                    background: "white",
                    transform: resetEnabled
                      ? "translateX(24px)"
                      : "translateX(0)",
                    transition: "transform 0.2s",
                  }}
                />
              </button>
            </div>

          
            <button
              onClick={handleResetData}
              disabled={!resetEnabled || resetting}
              style={{
                width: "100%",
                background:
                  resetEnabled && !resetting ? "#dc2626" : "#cbd5e1",
                color: resetEnabled ? "white" : "#64748b",
                border: "none",
                borderRadius: "8px",
                padding: "13px 20px",
                fontWeight: 700,
                fontSize: "14px",
                cursor:
                  resetEnabled && !resetting
                    ? "pointer"
                    : "not-allowed",
                transition: "background 0.2s",
              }}
            >
              {resetting
                ? "Resetting Company Data..."
                : resetEnabled
                ? "Reset Company Data"
                : "Enable switch to reset"}
            </button>

            <p
              style={{
                color: "#991b1b",
                fontSize: "12px",
                marginTop: "14px",
                lineHeight: 1.5,
              }}
            >
              Warning: This permanently removes operational data.
              Make sure you have a database backup before proceeding.
            </p>
          </section>
        </div>
      </main>
    </div>
  );
}