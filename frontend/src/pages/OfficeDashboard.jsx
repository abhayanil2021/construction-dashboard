import { useNavigate } from "react-router-dom";

export default function OfficeDashboard() {
  const navigate = useNavigate();

  const handleLogout = () => {
    sessionStorage.clear();
    navigate("/login");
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
      <div
        style={{
          background: "#0f172a",
          height: "80px",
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
          <div
            style={{
              fontSize: "20px",
              fontWeight: 700,
            }}
          >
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

      {/* Page Header */}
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
          Home › Office Staff
        </div>

        <h1
          style={{
            fontSize: "36px",
            fontWeight: 700,
            color: "#0f172a",
            margin: 0,
          }}
        >
          Office Dashboard
        </h1>

        <div
          style={{
            color: "#64748b",
            marginTop: "8px",
          }}
        >
          Manage reports and administrative tools
        </div>
      </div>

      {/* Cards */}
      <div
        style={{
          maxWidth: "1200px",
          margin: "0 auto",
          padding: "0 32px",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
          gap: "24px",
        }}
      >
        {/* Project Master Card */}
<div
  style={{
    background: "#fff",
    border: "1px solid #e2e8f0",
    borderRadius: "16px",
    padding: "24px",
    boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
  }}
>
  <div
    style={{
      fontSize: "14px",
      color: "#64748b",
      marginBottom: "8px",
      textTransform: "uppercase",
      fontWeight: 600,
    }}
  >
    Module
  </div>

  <h3
    style={{
      margin: 0,
      marginBottom: "12px",
      fontSize: "24px",
      color: "#0f172a",
    }}
  >
    Project Master
  </h3>

  <p
    style={{
      color: "#64748b",
      fontSize: "15px",
      lineHeight: "1.4",
      marginBottom: "20px",
    }}
  >
    View projects, BOQs, work orders and project details.
  </p>

  <button
    onClick={() => navigate("/project-master")}
    style={{
      background: "#16a34a",
      color: "white",
      border: "none",
      borderRadius: "8px",
      padding: "12px 20px",
      cursor: "pointer",
      fontWeight: 600,
    }}
  >
    Open Module
  </button>
</div>
        {/* Materials Card */}
        <div
          style={{
            background: "#fff",
            border: "1px solid #e2e8f0",
            borderRadius: "16px",
            padding: "24px",
            boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
          }}
        >
          <div
            style={{
              fontSize: "14px",
              color: "#64748b",
              marginBottom: "8px",
              textTransform: "uppercase",
              fontWeight: 600,
            }}
          >
            Module
          </div>

          <h3
            style={{
              margin: 0,
              marginBottom: "12px",
              fontSize: "24px",
              color: "#0f172a",
            }}
          >
            Materials
          </h3>

          <p
            style={{
              color: "#64748b",
              marginBottom: "20px",
            }}
          >
            Manage materials, units and inventory.
          </p>

          <button
            onClick={() => navigate("/office/materials")}
            style={{
              background: "#f59e0b",
              color: "white",
              border: "none",
              borderRadius: "8px",
              padding: "12px 20px",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Open Module
          </button>
        </div>
  
        <div
    style={{
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: "16px",
        padding: "30px",
        textAlign: "center",
    }}
>
    <div
        style={{
            fontSize: "14px",
            fontWeight: 700,
            color: "#64748b",
            marginBottom: "12px",
        }}
    >
        MODULE
    </div>

    <h2
        style={{
            margin: "0 0 15px 0",
            color: "#0f172a",
            fontSize: "24px",
            fontWeight: 700,
            lineHeight: 1.25,
        }}
    >
        Work Records Excel
    </h2>

    <p
        style={{
            color: "#64748b",
            fontSize: "15px",
            lineHeight: "1.4",
            marginBottom: "25px",
        }}
    >
        Download approved work records
        by project and date range.
    </p>

    <button
        onClick={() =>
            navigate("/office/work-records")
        }
        style={{
            padding: "12px 25px",
            background: "#2563eb",
            color: "white",
            border: "none",
            borderRadius: "7px",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: "15px",
        }}
    >
        Open Module
    </button>
</div>

        <div style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "24px", boxShadow: "0 1px 2px rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "14px", color: "#64748b", marginBottom: "8px", textTransform: "uppercase", fontWeight: 600 }}>Module</div>
          <h3 style={{ margin: 0, marginBottom: "12px", fontSize: "24px", color: "#0f172a" }}>Site Attendance</h3>
          <p style={{ color: "#64748b", marginBottom: "20px" }}>Daily site photos.</p>
          <button onClick={() => navigate("/office/site-attendance")} style={{ background: "#2563eb", color: "white", border: "none", borderRadius: "8px", padding: "12px 20px", cursor: "pointer", fontWeight: 600 }}>Open Module</button>
        </div>

        {/* Logout Card */}
        <div
          style={{
            background: "#fff",
            border: "1px solid #e2e8f0",
            borderRadius: "16px",
            padding: "24px",
            boxShadow: "0 1px 2px rgba(0,0,0,0.05)",
          }}
        >
          <div
            style={{
              fontSize: "14px",
              color: "#64748b",
              marginBottom: "8px",
              textTransform: "uppercase",
              fontWeight: 600,
            }}
          >
            Session
          </div>
          

          <h3
            style={{
              margin: 0,
              marginBottom: "12px",
              fontSize: "24px",
              color: "#0f172a",
            }}
          >
            Logout
          </h3>

          <p
            style={{
              color: "#64748b",
              marginBottom: "20px",
            }}
          >
          </p>

          <button
            onClick={handleLogout}
            style={{
              background: "#dc2626",
              color: "white",
              border: "none",
              borderRadius: "8px",
              padding: "12px 20px",
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}