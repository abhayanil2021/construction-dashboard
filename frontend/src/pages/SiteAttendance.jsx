import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

function localDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return year + "-" + month + "-" + day;
}

export default function SiteAttendance() {
  const navigate = useNavigate();
  const [now, setNow] = useState(new Date());
  const [slot, setSlot] = useState("morning");
  const [uploadState, setUploadState] = useState("");
  const [uploadedSlots, setUploadedSlots] = useState({});
  const [preview, setPreview] = useState("");

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  const date = localDate(now);
  const formattedDate = now.toLocaleDateString(undefined, {
    weekday: "long", day: "2-digit", month: "long", year: "numeric"
  });
  const formattedTime = now.toLocaleTimeString(undefined, {
    hour: "2-digit", minute: "2-digit", second: "2-digit"
  });

  const handlePhoto = async (event) => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setUploadState("Please select an image file.");
      event.target.value = "";
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setUploadState("The photo must be 12 MB or smaller.");
      event.target.value = "";
      return;
    }

    if (preview) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(file));
    setUploadState("Uploading photo to office…");

    const form = new FormData();
    form.append("attendance_date", date);
    form.append("slot", slot);
    form.append("engineer_name", sessionStorage.getItem("name") || "Site Engineer");
    form.append("taken_at", now.toISOString());
    form.append("photo", file);

    try {
      const response = await fetch(API_BASE + "/site-attendance/submit", {
        method: "POST",
        headers: { Authorization: "Bearer " + (sessionStorage.getItem("token") || "") },
        body: form
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || "Upload failed.");
      setUploadedSlots((current) => ({ ...current, [slot]: true }));
      setUploadState("Uploaded successfully. Office staff can view this photo now.");
    } catch (error) {
      setUploadState(error.message || "Upload failed. Please try again.");
    } finally {
      event.target.value = "";
    }
  };

  const handleLogout = () => {
    sessionStorage.clear();
    navigate("/login");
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
        <div style={{ fontSize: "14px", color: "#94a3b8", marginBottom: "8px" }}>Home › Site Engineer › Site Attendance</div>
        <h1 style={{ fontSize: "36px", fontWeight: 700, color: "#0f172a", margin: 0 }}>Site Attendance</h1>
        <p style={{ color: "#64748b", marginTop: "8px" }}>Capture the daily group photo for the site team. Photos upload to the office dashboard after capture.</p>

        <section style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "24px", boxShadow: "0 1px 2px rgba(0,0,0,0.05)", marginTop: "24px" }}>
          <div style={{ fontSize: "14px", color: "#64748b", marginBottom: "8px", textTransform: "uppercase", fontWeight: 600 }}>Site date and time</div>
          <div style={{ fontSize: "24px", fontWeight: 700, color: "#0f172a" }}>{formattedDate}</div>
          <div style={{ fontSize: "22px", fontWeight: 600, color: "#2563eb", marginTop: "6px", fontVariantNumeric: "tabular-nums" }}>{formattedTime}</div>
          <p style={{ color: "#64748b", fontSize: "13px", marginBottom: 0 }}>Date is based on this device's local clock. Check it is set to the site’s local time before submitting.</p>
        </section>

        <section style={{ background: "#fff", border: "1px solid #e2e8f0", borderRadius: "16px", padding: "24px", boxShadow: "0 1px 2px rgba(0,0,0,0.05)", marginTop: "24px" }}>
          <div style={{ fontSize: "14px", color: "#64748b", marginBottom: "8px", textTransform: "uppercase", fontWeight: 600 }}>Module</div>
          <h2 style={{ margin: "0 0 12px", fontSize: "24px", color: "#0f172a" }}>Today’s Group Photos</h2>
          <p style={{ color: "#64748b", marginBottom: "20px" }}>Take one group photo in each slot. If a slot already has a photo for today, taking another photo replaces that slot.</p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
            {["morning", "evening"].map((item) => (
              <button key={item} type="button" onClick={() => setSlot(item)} style={{ textAlign: "left", border: slot === item ? "2px solid #2563eb" : "1px solid #e2e8f0", background: slot === item ? "#eff6ff" : "#fff", borderRadius: "12px", padding: "16px", cursor: "pointer", color: "#0f172a" }}>
                <div style={{ fontSize: "14px", color: "#64748b", fontWeight: 600, marginBottom: "6px" }}>{item === "morning" ? "MORNING SLOT" : "EVENING SLOT"}</div>
                <div style={{ fontSize: "20px", fontWeight: 700 }}>{item === "morning" ? "Morning" : "Evening"}</div>
                <div style={{ fontSize: "13px", color: uploadedSlots[item] ? "#15803d" : "#64748b", marginTop: "8px" }}>{uploadedSlots[item] ? "Uploaded in this session" : "Select this photo slot"}</div>
              </button>
            ))}
          </div>

          <div style={{ marginTop: "20px", padding: "18px", background: "#f8fafc", borderRadius: "12px", border: "1px dashed #cbd5e1" }}>
            <label htmlFor="attendance-photo" style={{ display: "block", fontWeight: 700, color: "#0f172a", marginBottom: "10px" }}>Capture {slot === "morning" ? "morning" : "evening"} group photo</label>
            <input id="attendance-photo" type="file" accept="image/*" capture="environment" onChange={handlePhoto} style={{ display: "block", width: "100%", fontSize: "14px" }} />
            <p style={{ color: "#64748b", fontSize: "13px", marginBottom: 0 }}>On a phone, this opens the camera when supported. The photo uploads automatically after you take/select it.</p>
            {preview && <img src={preview} alt="Selected attendance photo preview" style={{ display: "block", maxWidth: "100%", maxHeight: "360px", objectFit: "contain", marginTop: "16px", borderRadius: "10px" }} />}
            {uploadState && <p role="status" style={{ fontSize: "14px", fontWeight: 600, color: uploadState.startsWith("Uploaded") ? "#15803d" : "#475569", marginBottom: 0 }}>{uploadState}</p>}
          </div>
        </section>

        <button onClick={handleLogout} style={{ marginTop: "24px", background: "#dc2626", color: "white", border: "none", borderRadius: "8px", padding: "12px 20px", cursor: "pointer", fontWeight: 600 }}>Logout</button>
      </main>
    </div>
  );
}
