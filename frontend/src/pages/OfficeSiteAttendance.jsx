import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
const authHeaders = () => ({ Authorization: "Bearer " + (sessionStorage.getItem("token") || "") });

export default function OfficeSiteAttendance() {
  const navigate = useNavigate();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedDate, setExpandedDate] = useState("");
  const [photoUrls, setPhotoUrls] = useState({});
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const photoUrlsRef = useRef({});

  useEffect(() => () => {
    Object.values(photoUrlsRef.current).forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const loadAttendance = async (silent = false) => {
    if (!silent) setLoading(true);
    setError("");
    try {
      const response = await fetch(API_BASE + "/site-attendance", { headers: authHeaders() });
      if (!response.ok) throw new Error(response.status === 401 ? "Your session expired. Please sign in again." : "Could not load attendance photos.");
      setRecords(await response.json());
    } catch (err) {
      setError(err.message || "Unable to connect to the server.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadAttendance();
    const refreshTimer = window.setInterval(() => loadAttendance(true), 30000);
    return () => window.clearInterval(refreshTimer);
  }, []);

  const days = useMemo(() => {
    const grouped = {};
    records.forEach((record) => {
      if (!grouped[record.attendance_date]) grouped[record.attendance_date] = {};
      grouped[record.attendance_date][record.slot] = record;
    });
    return Object.entries(grouped).sort(([a], [b]) => b.localeCompare(a));
  }, [records]);

  const formatDate = (date) => new Date(date + "T12:00:00").toLocaleDateString(undefined, {
    weekday: "long", day: "2-digit", month: "long", year: "numeric"
  });

  const formatTime = (value) => {
    if (!value) return "Time not recorded";
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  };

  const togglePhotos = async (date, slots) => {
    setExpandedDate(date);
    const needed = ["morning", "evening"].map((slot) => slots[slot]).filter((record) => record && !photoUrls[record.id]);
    if (!needed.length) return;
    try {
      const results = await Promise.all(needed.map(async (record) => {
        const response = await fetch(API_BASE + "/site-attendance/photo/" + record.id, { headers: authHeaders() });
        if (!response.ok) throw new Error("Could not retrieve one of the attendance photos.");
        return [record.id, URL.createObjectURL(await response.blob())];
      }));
      setPhotoUrls((current) => {
        const merged = { ...current, ...Object.fromEntries(results) };
        photoUrlsRef.current = merged;
        return merged;
      });
    } catch (err) {
      setError(err.message || "Could not load photos.");
    }
  };

  const deletePhoto = async (record) => {
    const slotName = record.slot === "morning" ? "morning" : "evening";
    if (!window.confirm("Delete this " + slotName + " photo? The engineer will be able to upload it again.")) return;
    try {
      const response = await fetch(API_BASE + "/site-attendance/" + record.id, {
        method: "DELETE",
        headers: authHeaders()
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Could not delete photo.");
      const cachedUrl = photoUrlsRef.current[record.id];
      if (cachedUrl) URL.revokeObjectURL(cachedUrl);
      setPhotoUrls((current) => {
        const next = { ...current };
        delete next[record.id];
        photoUrlsRef.current = next;
        return next;
      });
      setRecords((current) => current.filter((item) => item.id !== record.id));
      setError("");
    } catch (err) {
      setError(err.message || "Could not delete photo.");
    }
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

        <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center", margin: "24px 0" }}>
          <button onClick={() => navigate("/office")} style={{ background: "#e2e8f0", color: "#334155", border: "none", borderRadius: "8px", padding: "10px 16px", cursor: "pointer", fontWeight: 600 }}>Back to Dashboard</button>

        </div>
        {error && <div role="alert" style={{ background: "#fee2e2", color: "#991b1b", borderRadius: "10px", padding: "14px", marginBottom: "20px" }}>{error}</div>}
        {loading && <p style={{ color: "#64748b" }}>Loading attendance records…</p>}
        {!loading && !error && days.length === 0 && <section style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "32px", color: "#64748b" }}>No site attendance photos have been submitted yet.</section>}

        {!loading && days.map(([date, slots]) => (
          <section key={date} style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "24px", boxShadow: "0 1px 2px rgba(0,0,0,0.05)", marginBottom: "24px" }}>
            <div style={{ display: "flex", gap: "16px", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
              <h2 style={{ margin: 0, fontSize: "24px", color: "#0f172a" }}>{formatDate(date)}</h2>
              {expandedDate !== date && <button onClick={() => togglePhotos(date, slots)} style={{ background: "#2563eb", color: "white", border: "none", borderRadius: "8px", padding: "10px 16px", cursor: "pointer", fontWeight: "600" }}>View Photos</button>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "20px", marginTop: "20px" }}>
              {["morning", "evening"].map((slot) => {
                const record = slots[slot];
                return (
                  <div key={slot} style={{ border: "1px solid #e2e8f0", borderRadius: "12px", overflow: "hidden" }}>
                    <div style={{ padding: "14px 16px", background: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                      <div style={{ fontSize: "14px", color: "#64748b", fontWeight: 600, textTransform: "uppercase" }}>{slot} photo</div>
                      <div style={{ fontSize: "14px", color: "#0f172a", marginTop: "4px" }}>{record ? "Submitted by " + (record.engineer_name || "Site Engineer") : "Not submitted"}</div>
                      {record && <div style={{ fontSize: "12px", color: "#64748b", marginTop: "4px" }}>Captured: {formatTime(record.taken_at)}</div>}
                      {record && <button onClick={() => deletePhoto(record)} style={{ marginTop: "10px", background: "#dc2626", color: "white", border: "none", borderRadius: "7px", padding: "7px 12px", cursor: "pointer", fontSize: "13px", fontWeight: 600 }}>Delete photo</button>}
                    </div>
                    {expandedDate && expandedDate === date ? (
                      record && photoUrls[record.id] ? <img src={photoUrls[record.id]} alt={slot + " site attendance group"} onClick={() => setSelectedPhoto({ src: photoUrls[record.id], label: slot + " photo — " + formatDate(date) })} role="button" tabIndex={0} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") setSelectedPhoto({ src: photoUrls[record.id], label: slot + " photo — " + formatDate(date) }); }} title="Click to view larger" style={{ width: "100%", display: "block", objectFit: "contain", maxHeight: "480px", background: "#f1f5f9", cursor: "zoom-in" }} /> :
                      <div style={{ minHeight: "180px", display: "flex", alignItems: "center", justifyContent: "center", color: "#94a3b8", background: "#fafafa" }}>{record ? "Loading photo…" : "Awaiting photo"}</div>
                    ) : <div style={{ minHeight: "120px", display: "flex", alignItems: "center", justifyContent: "center", color: "#64748b", background: "#fafafa" }}>{record ? "Photo available" : "Awaiting photo"}</div>}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </main>
      {selectedPhoto && (
        <div onClick={() => setSelectedPhoto(null)} role="presentation" style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(15, 23, 42, 0.88)", display: "flex", alignItems: "center", justifyContent: "center", padding: "24px", cursor: "zoom-out" }}>
          <button onClick={() => setSelectedPhoto(null)} aria-label="Close photo" style={{ position: "absolute", top: "20px", right: "24px", border: "none", borderRadius: "8px", background: "white", color: "#0f172a", padding: "10px 14px", fontSize: "20px", cursor: "pointer" }}>×</button>
          <div style={{ color: "white", position: "absolute", top: "24px", left: "24px", fontWeight: 600 }}>{selectedPhoto.label}</div>
          <img src={selectedPhoto.src} alt={selectedPhoto.label} onClick={(event) => event.stopPropagation()} style={{ maxWidth: "95vw", maxHeight: "88vh", objectFit: "contain", borderRadius: "8px", cursor: "default" }} />
        </div>
      )}
    </div>
  );
}
