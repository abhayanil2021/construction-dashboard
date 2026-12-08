import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

export default function OfficeSiteAttendance() {
  const navigate = useNavigate();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAttendance = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(API_BASE + "/site-attendance");
      if (!response.ok) throw new Error("Could not load attendance photos.");
      setRecords(await response.json());
    } catch (err) {
      setError(err.message || "Unable to connect to the server.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadAttendance(); }, []);

  const days = useMemo(() => {
    const grouped = {};
    records.forEach((record) => {
      if (!grouped[record.attendance_date]) grouped[record.attendance_date] = {};
      grouped[record.attendance_date][record.slot] = record;
    });
    return Object.entries(grouped).sort(([a], [b]) => b.localeCompare(a));
  }, [records]);

  const formatDate = (date) => {
    const parsed = new Date(date + "T12:00:00");
    return parsed.toLocaleDateString(undefined, { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
  };

  const formatTime = (value) => {
    if (!value) return "Time not recorded";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  };

  return (
    <div style={{ minHeight: "100vh", background: "#f1f5f9", fontFamily: "Inter, sans-serif" }}>
      <header style={{ background: "#0f172a", minHeight: "80px", display: "flex", alignItems: "center", padding: "0 40px", color: "white" }}>
        <div style={{ width: "44px", height: "44px", borderRadius: "8px", background: "#2563eb", display: "flex", alignItems: "center", justifyContent: "center", marginRight: "16px", fontSize: "22px" }}>🏗️</div>
        <div>
          <div style={{ fontSize: "20px", fontWeight: 700 }}>Srusti Engineers</div>
          <div style={{ fontSize: "12px", color: "#94a3b8", letterSpacing: "0.08em" }}>DAILY PROGRESS DASHBOARD</div>
        </div>
      </header>

      <main style={{ maxWidth: "1200px", margin: "0 auto", padding: "32px" }}>
        <div style={{ fontSize: "14px", color: "#94a3b8", marginBottom: "8px" }}>Home › Office Staff › Site Attendance</div>
        <h1 style={{ fontSize: "36px", fontWeight: 700, color: "#0f172a", margin: 0 }}>Site Attendance</h1>
        <p style={{ color: "#64748b", marginTop: "8px" }}>Daily site-team photos submitted by the engineer, organized into morning and evening slots.</p>
        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", margin: "24px 0" }}>
          <button onClick={() => navigate("/office")} style={{ background: "#e2e8f0", color: "#334155", border: "none", borderRadius: "8px", padding: "10px 16px", cursor: "pointer", fontWeight: 600 }}>Back to Dashboard</button>
          <button onClick={loadAttendance} disabled={loading} style={{ background: "#2563eb", color: "white", border: "none", borderRadius: "8px", padding: "10px 16px", cursor: loading ? "wait" : "pointer", fontWeight: 600 }}>{loading ? "Refreshing…" : "Refresh Photos"}</button>
        </div>
        {error && <div role="alert" style={{ background: "#fee2e2", color: "#991b1b", borderRadius: "10px", padding: "14px", marginBottom: "20px" }}>{error}</div>}
        {loading && <p style={{ color: "#64748b" }}>Loading attendance photos…</p>}
        {!loading && !error && days.length === 0 && <section style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "32px", color: "#64748b" }}>No site attendance photos have been submitted yet.</section>}

        {!loading && days.map(([date, slots]) => (
          <section key={date} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "24px", boxShadow: "0 1px 2px rgba(0,0,0,0.05)", marginBottom: "24px" }}>
            <h2 style={{ margin: "0 0 20px", fontSize: "24px", color: "#0f172a" }}>{formatDate(date)}</h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "20px" }}>
              {["morning", "evening"].map((slot) => {
                const record = slots[slot];
                return (
                  <div key={slot} style={{ border: "1px solid #e2e8f0", borderRadius: "12px", overflow: "hidden" }}>
                    <div style={{ padding: "14px 16px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                      <div style={{ fontSize: "14px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>{slot} photo</div>
                      <div style={{ fontSize: "14px", color: "#0f172a", marginTop: "4px" }}>{record ? "Submitted by " + (record.engineer_name || "Site Engineer") : "Not submitted"}</div>
                      {record && <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>Captured: {formatTime(record.taken_at)}</div>}
                    </div>
                    {record ? <img src={API_BASE + "/site-attendance/photo/" + record.id} alt={slot + " site attendance group"} loading="lazy" style={{ width: "100%", display: "block", objectFit: "contain", maxHeight: "480px", background: "#f1f5f9" }} /> : <div style={{ minHeight: "180px", display: "flex", alignItems: "center", justifyContent: "center", color: "#94a3b8", background: "#fafafa" }}>Awaiting photo</div>}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
