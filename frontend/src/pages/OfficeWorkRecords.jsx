import { useEffect, useState } from "react";

const API_BASE = "http://127.0.0.1:8000";

export default function OfficeWorkRecords() {
    const [projects, setProjects] = useState([]);
    const [projectId, setProjectId] = useState("");
    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");
    const [loading, setLoading] = useState(true);
    const [downloading, setDownloading] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const loadProjects = async () => {
            try {
                setLoading(true);
                setError("");

                const response = await fetch(
                    `${API_BASE}/projects`
                );

                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.detail ||
                        "Failed to load projects."
                    );
                }

                setProjects(
                    Array.isArray(data)
                        ? data
                        : []
                );

            } catch (err) {
                console.error(err);

                setError(
                    err.message ||
                    "Failed to load projects."
                );

            } finally {
                setLoading(false);
            }
        };

        loadProjects();
    }, []);

    const handleDownload = async () => {
        setError("");

        if (!projectId) {
            setError("Please select a project.");
            return;
        }

        if (!fromDate) {
            setError("Please select From Date.");
            return;
        }

        if (!toDate) {
            setError("Please select To Date.");
            return;
        }

        if (fromDate > toDate) {
            setError(
                "From Date cannot be after To Date."
            );
            return;
        }

        try {
            setDownloading(true);

            const url =
                `${API_BASE}/work-records/` +
                `${encodeURIComponent(projectId)}/download` +
                `?from_date=${encodeURIComponent(fromDate)}` +
                `&to_date=${encodeURIComponent(toDate)}`;

            const response = await fetch(url);

            if (!response.ok) {
                let message =
                    "Failed to generate Excel.";

                try {
                    const data =
                        await response.json();

                    message =
                        data.detail ||
                        message;
                } catch {
                }

                throw new Error(message);
            }

            const blob =
                await response.blob();

            const downloadUrl =
                window.URL.createObjectURL(blob);

            const link =
                document.createElement("a");

            link.href = downloadUrl;

            link.download =
                `Work_Records_${projectId}_` +
                `${fromDate}_to_${toDate}.xlsx`;

            document.body.appendChild(link);

            link.click();

            link.remove();

            window.URL.revokeObjectURL(
                downloadUrl
            );

        } catch (err) {
            console.error(err);

            setError(
                err.message ||
                "Failed to download Excel."
            );

        } finally {
            setDownloading(false);
        }
    };

    if (loading) {
        return (
            <div>
                Loading projects...
            </div>
        );
    }

    return (
        <div
            style={{
                minHeight: "100vh",
                padding: "40px",
                background: "#f8fafc",
                boxSizing: "border-box",
            }}
        >
            <div
                style={{
                    maxWidth: "900px",
                    margin: "0 auto",
                }}
            >
                <button
                    type="button"
                    onClick={() =>
                        window.history.back()
                    }
                    style={{
                        padding: "10px 18px",
                        borderRadius: "6px",
                        border:
                            "1px solid #cbd5e1",
                        background: "white",
                        cursor: "pointer",
                        marginBottom: "25px",
                    }}
                >
                    ← Back
                </button>

                <div
                    style={{
                        background: "white",
                        border:
                            "1px solid #e2e8f0",
                        borderRadius: "12px",
                        padding: "35px",
                    }}
                >
                    <h1
                        style={{
                            marginTop: 0,
                            marginBottom: "10px",
                        }}
                    >
                        Work Records Excel
                    </h1>

                    <p
                        style={{
                            color: "#64748b",
                            marginBottom: "30px",
                        }}
                    >
                        Download approved work records
                        for a selected project and
                        date range.
                    </p>

                    {error && (
                        <div
                            style={{
                                background: "#fee2e2",
                                color: "#991b1b",
                                padding: "14px",
                                borderRadius: "7px",
                                marginBottom: "25px",
                            }}
                        >
                            {error}
                        </div>
                    )}

                    <div
                        style={{
                            marginBottom: "22px",
                        }}
                    >
                        <label
                            style={{
                                display: "block",
                                fontWeight: 600,
                                marginBottom: "8px",
                            }}
                        >
                            Project
                        </label>

                        <select
                            value={projectId}
                            onChange={(event) =>
                                setProjectId(
                                    event.target.value
                                )
                            }
                            style={{
                                width: "100%",
                                padding: "12px",
                                border:
                                    "1px solid #cbd5e1",
                                borderRadius: "6px",
                                fontSize: "15px",
                                boxSizing:
                                    "border-box",
                            }}
                        >
                            <option value="">
                                Select Project
                            </option>

                            {projects.map(
                                (project) => (
                                    <option
                                        key={
                                            project.project_id
                                        }
                                        value={
                                            project.project_id
                                        }
                                    >
                                        {project.project_name ||
                                            project.project_id}
                                    </option>
                                )
                            )}
                        </select>
                    </div>

                    <div
                        style={{
                            display: "grid",
                            gridTemplateColumns:
                                "1fr 1fr",
                            gap: "20px",
                        }}
                    >
                        <div>
                            <label
                                style={{
                                    display: "block",
                                    fontWeight: 600,
                                    marginBottom: "8px",
                                }}
                            >
                                From Date
                            </label>

                            <input
                                type="date"
                                value={fromDate}
                                onChange={(event) =>
                                    setFromDate(
                                        event.target.value
                                    )
                                }
                                style={{
                                    width: "100%",
                                    padding: "12px",
                                    border:
                                        "1px solid #cbd5e1",
                                    borderRadius: "6px",
                                    fontSize: "15px",
                                    boxSizing:
                                        "border-box",
                                }}
                            />
                        </div>

                        <div>
                            <label
                                style={{
                                    display: "block",
                                    fontWeight: 600,
                                    marginBottom: "8px",
                                }}
                            >
                                To Date
                            </label>

                            <input
                                type="date"
                                value={toDate}
                                onChange={(event) =>
                                    setToDate(
                                        event.target.value
                                    )
                                }
                                style={{
                                    width: "100%",
                                    padding: "12px",
                                    border:
                                        "1px solid #cbd5e1",
                                    borderRadius: "6px",
                                    fontSize: "15px",
                                    boxSizing:
                                        "border-box",
                                }}
                            />
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleDownload}
                        disabled={downloading}
                        style={{
                            marginTop: "30px",
                            padding:
                                "13px 24px",
                            background:
                                downloading
                                    ? "#94a3b8"
                                    : "#2563eb",
                            color: "white",
                            border: "none",
                            borderRadius: "7px",
                            cursor:
                                downloading
                                    ? "not-allowed"
                                    : "pointer",
                            fontSize: "16px",
                            fontWeight: 600,
                        }}
                    >
                        {downloading
                            ? "Generating Excel..."
                            : "Download Excel"}
                    </button>
                </div>
            </div>
        </div>
    );
}
