
import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";

import API_BASE from "../config/api";

export default function ProjectDetails() {
    const { projectId } = useParams();
    const navigate = useNavigate();

    const [project, setProject] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;

        const fetchProject = async () => {
            if (!projectId) {
                setError("Project ID is missing.");
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError("");

                const response = await fetch(
                    `${API_BASE}/projects/${encodeURIComponent(projectId)}`
                );

                if (!response.ok) {
                    throw new Error("Unable to load project details.");
                }

                const data = await response.json();

                if (active) {
                    setProject(data);
                }
            } catch (err) {
                if (active) {
                    setError(err.message || "Something went wrong.");
                    setProject(null);
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };

        fetchProject();

        return () => {
            active = false;
        };
    }, [projectId]);

    const styles = {
        page: {
            minHeight: "100vh",
            background: "#f3f5f8",
            padding: "32px 5%",
            fontFamily: "Arial, sans-serif",
            color: "#172033",
            boxSizing: "border-box",
        },
        container: {
            maxWidth: "1100px",
            margin: "0 auto",
        },
        topBar: {
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "32px",
        },
        backButton: {
            padding: "10px 16px",
            background: "#ffffff",
            border: "1px solid #d1d5db",
            borderRadius: "6px",
            color: "#27364b",
            fontWeight: "600",
            cursor: "pointer",
        },
        heading: {
            fontSize: "30px",
            fontWeight: "700",
            margin: "0 0 8px",
            color: "#172033",
        },
        subtitle: {
            color: "#64748b",
            margin: 0,
            fontSize: "14px",
        },
        card: {
            background: "#ffffff",
            border: "1px solid #e0e5ec",
            borderRadius: "10px",
            padding: "28px",
            marginTop: "24px",
        },
        projectHeader: {
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "16px",
            flexWrap: "wrap",
            paddingBottom: "22px",
            borderBottom: "1px solid #e5e7eb",
        },
        projectName: {
            fontSize: "23px",
            fontWeight: "700",
            margin: "0 0 8px",
            color: "#172033",
        },
        projectId: {
            fontSize: "14px",
            color: "#64748b",
            margin: 0,
        },
        status: {
            padding: "7px 13px",
            borderRadius: "20px",
            fontSize: "13px",
            fontWeight: "700",
            background:
                project?.status?.toLowerCase() === "active"
                    ? "#dcfce7"
                    : "#f1f5f9",
            color:
                project?.status?.toLowerCase() === "active"
                    ? "#166534"
                    : "#475569",
        },
        detailsGrid: {
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "24px",
            paddingTop: "25px",
        },
        detailLabel: {
            fontSize: "13px",
            color: "#64748b",
            marginBottom: "8px",
        },
        detailValue: {
            fontSize: "16px",
            fontWeight: "600",
            color: "#172033",
            margin: 0,
            overflowWrap: "anywhere",
        },
        sectionTitle: {
            fontSize: "19px",
            fontWeight: "700",
            margin: "0 0 8px",
            color: "#172033",
        },
        sectionDescription: {
            fontSize: "14px",
            color: "#64748b",
            margin: "0 0 22px",
        },
        actionCard: {
            background: "#ffffff",
            border: "1px solid #e0e5ec",
            borderRadius: "10px",
            padding: "25px",
            marginTop: "22px",
        },
        boqButton: {
            padding: "12px 22px",
            background: "#1d4ed8",
            color: "#ffffff",
            border: "1px solid #1d4ed8",
            borderRadius: "6px",
            fontSize: "14px",
            fontWeight: "700",
            cursor: "pointer",
        },
    };

    if (loading) {
        return (
            <div style={styles.page}>
                <div style={styles.container}>
                    <p>Loading project details...</p>
                </div>
            </div>
        );
    }

    if (error || !project) {
        return (
            <div style={styles.page}>
                <div style={styles.container}>
                    <button
                        style={styles.backButton}
                        onClick={() => navigate("/project-master")}
                    >
                        ← Back to Projects
                    </button>

                    <p style={{ color: "#b91c1c", marginTop: "25px" }}>
                        {error || "Project not found."}
                    </p>
                </div>
            </div>
        );
    }

    return (
        <div style={styles.page}>
            <div style={styles.container}>
                <div style={styles.topBar}>
                    <button
                        style={styles.backButton}
                        onClick={() => navigate("/project-master")}
                    >
                        ← Back to Projects
                    </button>
                </div>

                <div>
                    <h1 style={styles.heading}>Project Overview</h1>
                    <p style={styles.subtitle}>
                        View project information and manage project documents.
                    </p>
                </div>

                <div style={styles.card}>
                    <div style={styles.projectHeader}>
                        <div>
                            <h2 style={styles.projectName}>
                                {project.project_name || "Unnamed Project"}
                            </h2>

                            <p style={styles.projectId}>
                                Project ID: {project.project_id || projectId}
                            </p>
                        </div>

                        <span style={styles.status}>
                            {project.status || "Unknown"}
                        </span>
                    </div>

                    <div style={styles.detailsGrid}>
                        <div>
                            <p style={styles.detailLabel}>CLIENT</p>
                            <p style={styles.detailValue}>
                                {project.client_name || "Not provided"}
                            </p>
                        </div>

                        <div>
                            <p style={styles.detailLabel}>LOCATION</p>
                            <p style={styles.detailValue}>
                                {project.location || "Not provided"}
                            </p>
                        </div>

                        <div>
                            <p style={styles.detailLabel}>PROJECT ID</p>
                            <p style={styles.detailValue}>
                                {project.project_id || projectId}
                            </p>
                        </div>

                        <div>
                            <p style={styles.detailLabel}>STATUS</p>
                            <p style={styles.detailValue}>
                                {project.status || "Unknown"}
                            </p>
                        </div>
                    </div>
                </div>

                <div style={styles.actionCard}>
                    <h3 style={styles.sectionTitle}>Project Documents</h3>

                    <p style={styles.sectionDescription}>
                        Access and manage the Bill of Quantities for this project.
                    </p>

                    <button
                        style={styles.boqButton}
                        onClick={() => navigate(`/project/${projectId}/boq`)}
                    >
                        View BOQ →
                    </button>
                </div>
            </div>
        </div>
    );
}
