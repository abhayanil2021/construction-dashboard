import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import API_BASE from "../config/api";
import "../styles/ProjectMaster.css";

export default function ProjectMaster() {
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [projectId, setProjectId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [clientName, setClientName] = useState("");
  const [location, setLocation] = useState("");
  const [status, setStatus] = useState("Active");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  const loadProjects = async ({ silent = false } = {}) => {
    try {
      if (!silent) setLoading(true);
      setError("");

      const response = await fetch(`${API_BASE}/projects`);
      if (!response.ok) {
        throw new Error("Unable to load projects.");
      }

      const data = await response.json();
      setProjects(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Load projects error:", err);
      setError(err.message || "Unable to load projects.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const resetForm = () => {
    setProjectId("");
    setProjectName("");
    setClientName("");
    setLocation("");
    setStatus("Active");
  };

  
const saveProject = async (event) => {
  event.preventDefault();

  const savedProject = {
    project_id: projectId.trim(),
    project_name: projectName.trim(),
    client_name: clientName.trim(),
    location: location.trim(),
    status,
  };

  if (!savedProject.project_id || !savedProject.project_name) {
    alert("Project ID and Project Name are required.");
    return;
  }

  if (saving) return;

  try {
    setSaving(true);

    const response = await fetch(`${API_BASE}/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(savedProject),
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.detail || data.message || "Unable to save project."
      );
    }

    // Reflect the successful database write immediately. Refresh in the
    // background so the user does not wait for a second API request.
    setProjects((current) => [
      ...current.filter((item) => item.project_id !== savedProject.project_id),
      savedProject,
    ]);
    setShowModal(false);
    resetForm();
    alert("Project saved successfully.");

    void loadProjects({ silent: true });
  } catch (err) {
    console.error("Save project error:", err);
    alert(err.message || "Unable to save project.");
  } finally {
    setSaving(false);
  }
};

  const deleteProject = async (id) => {
    const confirmed = window.confirm(
      `Delete project "${id}"?\n\nThis action may also affect data linked to this project.`
    );

    if (!confirmed) return;

    try {
      const response = await fetch(
        `${API_BASE}/projects/${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.detail || data.message || "Unable to delete project.");
      }

      await loadProjects();
      alert(data.message || "Project deleted successfully.");
    } catch (err) {
      console.error("Delete project error:", err);
      alert(err.message || "Unable to delete project.");
    }
  };

  const filteredProjects = projects.filter((project) => {
    const term = search.trim().toLowerCase();
    if (!term) return true;

    return [
      project.project_id,
      project.project_name,
      project.client_name,
      project.location,
      project.status,
    ].some((value) => String(value || "").toLowerCase().includes(term));
  });

  const styles = {
    page: {
      minHeight: "100vh",
      boxSizing: "border-box",
      background: "#f3f5f8",
      color: "#172033",
      fontFamily: "Arial, sans-serif",
      padding: "36px clamp(16px, 4vw, 48px)",
    },
    container: {
      maxWidth: "1250px",
      margin: "0 auto",
    },
    header: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: "18px",
      flexWrap: "wrap",
      marginBottom: "28px",
    },
    title: {
      margin: 0,
      color: "#111827",
      fontSize: "34px",
      fontWeight: 700,
      letterSpacing: "-0.5px",
    },
    subtitle: {
      margin: "8px 0 0",
      color: "#64748b",
      fontSize: "14px",
    },
    primaryButton: {
      background: "#2563eb",
      color: "#ffffff",
      border: "1px solid #2563eb",
      borderRadius: "7px",
      padding: "11px 17px",
      fontWeight: 700,
      fontSize: "14px",
      cursor: "pointer",
    },
    panel: {
      background: "#ffffff",
      border: "1px solid #dce2ea",
      borderRadius: "10px",
      padding: "22px",
    },
    toolbar: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: "14px",
      flexWrap: "wrap",
      marginBottom: "18px",
    },
    search: {
      width: "min(100%, 380px)",
      boxSizing: "border-box",
      padding: "11px 13px",
      border: "1px solid #cbd5e1",
      borderRadius: "7px",
      fontSize: "14px",
      outlineColor: "#2563eb",
    },
    tableWrap: {
      width: "100%",
      overflowX: "auto",
      border: "1px solid #d7dee8",
      borderRadius: "8px",
    },
    table: {
      width: "100%",
      minWidth: "760px",
      borderCollapse: "collapse",
      fontSize: "14px",
    },
    th: {
      background: "#111a2e",
      color: "#ffffff",
      padding: "15px 16px",
      textAlign: "left",
      fontWeight: 700,
      borderRight: "1px solid #344054",
      whiteSpace: "nowrap",
    },
    td: {
      padding: "15px 16px",
      borderBottom: "1px solid #e1e6ed",
      color: "#273449",
      verticalAlign: "middle",
    },
    deleteButton: {
      background: "#dc2626",
      color: "#ffffff",
      border: "1px solid #dc2626",
      borderRadius: "6px",
      padding: "8px 12px",
      fontWeight: 600,
      cursor: "pointer",
    },
    statusPill: (value) => {
      const active = String(value || "").toLowerCase() === "active";
      const completed = String(value || "").toLowerCase() === "completed";
      return {
        display: "inline-block",
        padding: "5px 10px",
        borderRadius: "5px",
        fontSize: "12px",
        fontWeight: 700,
        background: active ? "#dcfce7" : completed ? "#dbeafe" : "#f1f5f9",
        color: active ? "#166534" : completed ? "#1e40af" : "#475569",
      };
    },
    overlay: {
      position: "fixed",
      inset: 0,
      zIndex: 1000,
      background: "rgba(15, 23, 42, 0.55)",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      padding: "18px",
    },
    modal: {
      width: "100%",
      maxWidth: "520px",
      maxHeight: "90vh",
      overflowY: "auto",
      background: "var(--project-modal-bg, #ffffff)",
      color: "var(--project-modal-text, #172033)",
      borderRadius: "12px",
      border: "1px solid var(--project-modal-border, #dce2ea)",
      padding: "26px",
      boxSizing: "border-box",
    },
    label: {
      display: "block",
      color: "var(--project-modal-label, #334155)",
      fontSize: "13px",
      fontWeight: 700,
      marginBottom: "7px",
    },
    input: {
      width: "100%",
      boxSizing: "border-box",
      padding: "11px 12px",
      border: "1px solid #cbd5e1",
      borderRadius: "7px",
      fontSize: "14px",
      marginBottom: "16px",
      outlineColor: "#2563eb",
      background: "var(--project-input-bg, #ffffff)",
      color: "var(--project-input-text, #111827)",
      caretColor: "var(--project-input-text, #111827)",
      colorScheme: "light dark",
    },
    secondaryButton: {
      background: "#ffffff",
      color: "#334155",
      border: "1px solid #cbd5e1",
      borderRadius: "7px",
      padding: "11px 17px",
      fontWeight: 600,
      cursor: "pointer",
    },
  };

  return (
    <div style={styles.page}>
      <main style={styles.container}>
        <div style={styles.header}>
          <div>
            <h1 style={styles.title}>Project Master</h1>
            <p style={styles.subtitle}>
              Create, view and manage your construction projects.
            </p>
          </div>

          <button
            type="button"
            style={styles.primaryButton}
            onClick={() => setShowModal(true)}
          >
            + Add Project
          </button>
        </div>

        <section style={styles.panel}>
          <div style={styles.toolbar}>
            <div>
              <div style={{ fontSize: "18px", fontWeight: 700, color: "#172033" }}>
                Projects
              </div>
              <div style={{ fontSize: "13px", color: "#64748b", marginTop: "5px" }}>
                {loading ? "Loading projects..." : `${filteredProjects.length} project(s)`}
              </div>
            </div>

            <input
              type="search"
              placeholder="Search by project, client or location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={styles.search}
            />
          </div>

          {error && (
            <div
              style={{
                padding: "12px 14px",
                marginBottom: "16px",
                border: "1px solid #fecaca",
                borderRadius: "7px",
                background: "#fef2f2",
                color: "#991b1b",
                fontSize: "14px",
              }}
            >
              {error}
              <button
                type="button"
                onClick={loadProjects}
                style={{ marginLeft: "12px", cursor: "pointer" }}
              >
                Retry
              </button>
            </div>
          )}

          <div style={styles.tableWrap}>
            <table style={styles.table}>
              <thead>
                <tr>
                  <th style={styles.th}>Project ID</th>
                  <th style={styles.th}>Project Name</th>
                  <th style={styles.th}>Client</th>
                  <th style={styles.th}>Location</th>
                  <th style={styles.th}>Status</th>
                  <th style={{ ...styles.th, textAlign: "center" }}>Actions</th>
                </tr>
              </thead>

              <tbody>
                {!loading && filteredProjects.length === 0 && (
                  <tr>
                    <td
                      colSpan="6"
                      style={{
                        ...styles.td,
                        textAlign: "center",
                        padding: "38px 16px",
                        color: "#64748b",
                      }}
                    >
                      {projects.length === 0
                        ? "No projects have been added yet. Select Add Project to get started."
                        : "No projects match your search."}
                    </td>
                  </tr>
                )}

                {filteredProjects.map((project, index) => (
                  <tr
                    key={project.project_id}
                    onClick={() =>
                      navigate(`/project/${encodeURIComponent(project.project_id)}`)
                    }
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = "#f3f6fa";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background =
                        index % 2 === 0 ? "#ffffff" : "#f8fafc";
                    }}
                    style={{
                      cursor: "pointer",
                      background: index % 2 === 0 ? "#ffffff" : "#f8fafc",
                    }}
                  >
                    <td style={styles.td}>{project.project_id}</td>
                    <td style={{ ...styles.td, fontWeight: 700, color: "#172033" }}>
                      {project.project_name}
                    </td>
                    <td style={styles.td}>{project.client_name || "—"}</td>
                    <td style={styles.td}>{project.location || "—"}</td>
                    <td style={styles.td}>
                      <span style={styles.statusPill(project.status)}>
                        {project.status || "Unknown"}
                      </span>
                    </td>
                    <td style={{ ...styles.td, textAlign: "center" }}>
                      <button
                        type="button"
                        style={styles.deleteButton}
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteProject(project.project_id);
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}

                {loading && (
                  <tr>
                    <td colSpan="6" style={{ ...styles.td, textAlign: "center" }}>
                      Loading projects...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      {showModal && (
        <div
          style={styles.overlay}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) {
              setShowModal(false);
              resetForm();
            }
          }}
        >
          <form className="project-form-modal" style={styles.modal} onSubmit={saveProject}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "8px",
              }}
            >
              <h2 style={{ margin: 0, fontSize: "22px", color: "var(--project-modal-text, #172033)" }}>
                Add New Project
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  resetForm();
                }}
                disabled={saving}
                style={{
                  border: "none",
                  background: "transparent",
                  fontSize: "24px",
                  color: "#64748b",
                  cursor: "pointer",
                }}
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <p style={{ margin: "7px 0 22px", color: "#64748b", fontSize: "14px" }}>
              Enter the basic information for the new project.
            </p>

            <label style={styles.label}>Project ID *</label>
            <input
              required
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              placeholder="e.g. P001, ABC"
              style={styles.input}
            />

            <label style={styles.label}>Project Name *</label>
            <input
              required
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Enter project name"
              style={styles.input}
            />

            <label style={styles.label}>Client Name</label>
            <input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Enter client name"
              style={styles.input}
            />

            <label style={styles.label}>Location</label>
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Enter project location"
              style={styles.input}
            />

            <label style={styles.label}>Project Status</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              style={styles.input}
            >
              <option value="Active">Active</option>
              <option value="On Hold">On Hold</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
                marginTop: "6px",
              }}
            >
              <button
                type="button"
                style={styles.secondaryButton}
                disabled={saving}
                onClick={() => {
                  setShowModal(false);
                  resetForm();
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                style={{
                  ...styles.primaryButton,
                  opacity: saving ? 0.7 : 1,
                  cursor: saving ? "not-allowed" : "pointer",
                }}
                disabled={saving}
              >
                {saving ? "Saving..." : "Save Project"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
