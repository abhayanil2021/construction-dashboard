import { useState } from "react";
import { useNavigate } from "react-router-dom";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

export default function Login() {
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [serverWakeNotice, setServerWakeNotice] = useState(false);

  const navigate = useNavigate();

  const handleLogin = async (event) => {
    event.preventDefault();

    if (!userId.trim() || !password) {
      alert("Please enter both User ID and password.");
      return;
    }

    setLoading(true);
    setServerWakeNotice(false);
    const wakeNoticeTimer = window.setTimeout(() => setServerWakeNotice(true), 5000);

    try {
      const res = await fetch(`${API_BASE}/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          user_id: userId.trim(),
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        alert(data.detail || "Login failed");
        return;
      }

      const role = String(data.role || "").trim().toLowerCase();
      const name = data.name || "";

      const roleRoutes = {
        admin: "/admin",
        owner: "/owner",
        site_engineer: "/engineer",
        office_staff: "/office",
      };

      const destination = roleRoutes[role];

      if (!destination) {
        alert(`Your account has an unsupported role: ${role || "not provided"}. Please contact the administrator.`);
        return;
      }

      sessionStorage.setItem("token", data.token || "");
      sessionStorage.setItem("role", role);
      sessionStorage.setItem("name", name);

      navigate(destination, { replace: true });
    } catch (err) {
      console.error("Login error:", err);
      alert("Unable to connect to server");
    } finally {
      window.clearTimeout(wakeNoticeTimer);
      setLoading(false);
      setServerWakeNotice(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f1f5f9",
        fontFamily: "Inter, sans-serif",
      }}
    >
      <div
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
          🏠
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
      </div>

      <div
        style={{
          maxWidth: "1200px",
          margin: "0 auto",
          padding: "32px",
        }}
      >
        <div
          style={{
            fontSize: "14px",
            color: "#94a3b8",
            marginBottom: "8px",
          }}
        >
          Home › Login
        </div>

        <h1
          style={{
            fontSize: "36px",
            fontWeight: 700,
            color: "#0f172a",
            margin: 0,
          }}
        >
          Sign In
        </h1>
      </div>

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          padding: "24px 16px 48px",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: "520px",
            boxSizing: "border-box",
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "16px",
            padding: "32px",
            boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
          }}
        >
          <div style={{ textAlign: "center", marginBottom: "32px" }}>
            <div
              style={{
                width: "56px",
                height: "56px",
                background: "#eff6ff",
                borderRadius: "8px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 16px",
                fontSize: "24px",
              }}
            >
              🔒
            </div>

            <div
              style={{
                fontSize: "28px",
                fontWeight: 700,
                color: "#1e293b",
                marginBottom: "8px",
              }}
            >
              Dashboard Login
            </div>

            <div style={{ color: "#64748b", fontSize: "14px" }}>
              Enter your credentials to continue
            </div>
          </div>

          <form onSubmit={handleLogin}>
            <div style={{ marginBottom: "16px" }}>
              <label
                htmlFor="userId"
                style={{
                  display: "block",
                  marginBottom: "8px",
                  color: "#334155",
                  fontSize: "14px",
                  fontWeight: 600,
                }}
              >
                User ID
              </label>

              <input
                id="userId"
                type="text"
                autoComplete="username"
                value={userId}
                onChange={(event) => setUserId(event.target.value)}
                placeholder="Enter User ID"
                required
                style={{
                  width: "100%",
                  height: "48px",
                  padding: "0 16px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px",
                  fontSize: "14px",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div style={{ marginBottom: "24px" }}>
              <label
                htmlFor="password"
                style={{
                  display: "block",
                  marginBottom: "8px",
                  color: "#334155",
                  fontSize: "14px",
                  fontWeight: 600,
                }}
              >
                Password
              </label>

              <input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Enter Password"
                required
                style={{
                  width: "100%",
                  height: "48px",
                  padding: "0 16px",
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px",
                  fontSize: "14px",
                  outline: "none",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              style={{
                width: "100%",
                height: "48px",
                background: loading ? "#93c5fd" : "#2563eb",
                color: "white",
                border: "none",
                borderRadius: "8px",
                fontSize: "15px",
                fontWeight: 600,
                cursor: loading ? "not-allowed" : "pointer",
              }}
            >
              {loading ? (serverWakeNotice ? "Waiting for server..." : "Signing in...") : "Sign In"}
            </button>
          {loading && serverWakeNotice && (
            <p role="status" style={{ color: "#64748b", fontSize: "13px", lineHeight: 1.5, marginTop: "12px" }}>
              The server may be starting after inactivity. This can take up to a minute on the free hosting plan; please keep this page open.
            </p>
          )}
          </form>
        </div>
      </div>
    </div>
  );
}
