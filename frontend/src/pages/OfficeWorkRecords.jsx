import { useEffect, useState } from "react";
import API_BASE from "../config/api";
import "../App.css";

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
                const response = await fetch(`${API_BASE}/projects`);
                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.detail || "Failed to load projects.");
                }

                setProjects(Array.isArray(data) ? data : []);
            } catch (err) {
                console.error(err);
                setError(err.message || "Failed to load projects.");
            } finally {
                setLoading(false);
            }
        };

        loadProjects();
    }, []);

    const handleDownload = async () => {
        setError("");

        if (!projectId) return setError("Please select a project.");
        if (!fromDate) return setError("Please select From Date.");
        if (!toDate) return setError("Please select To Date.");
        if (fromDate > toDate) return setError("From Date cannot be after To Date.");

        try {
            setDownloading(true);
            const url =
                `${API_BASE}/work-records/${encodeURIComponent(projectId)}/download` +
                `?from_date=${encodeURIComponent(fromDate)}&to_date=${encodeURIComponent(toDate)}`;
            const response = await fetch(url);

            if (!response.ok) {
                let message = "Failed to generate Excel.";
                try {
                    const data = await response.json();
                    message = data.detail || message;
                } catch {
                    // Keep the fallback message when the response is not JSON.
                }
                throw new Error(message);
            }

            const blob = await response.blob();
            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = downloadUrl;
            link.download = `Work_Records_${projectId}_${fromDate}_to_${toDate}.xlsx`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(downloadUrl);
        } catch (err) {
            console.error(err);
            setError(err.message || "Failed to download Excel.");
        } finally {
            setDownloading(false);
        }
    };

    if (loading) {
        return (
            <main className="work-records-page">
                <div className="work-records-loading" role="status">Loading projects...</div>
            </main>
        );
    }

    return (
        <main className="work-records-page">
            <div className="work-records-container">
                <button
                    type="button"
                    className="work-records-back"
                    onClick={() => window.history.back()}
                >
                    <span aria-hidden="true">←</span> Back
                </button>

                <section className="work-records-card">
                    <header className="work-records-header">
                        <span className="work-records-eyebrow">REPORTS &amp; EXPORTS</span>
                        <h1>Work Records Excel</h1>
                        <p>Download approved work records for a selected project and date range.</p>
                    </header>

                    {error && (
                        <div className="work-records-error" role="alert">
                            {error}
                        </div>
                    )}

                    <div className="work-records-field">
                        <label htmlFor="work-records-project">Project</label>
                        <select
                            id="work-records-project"
                            value={projectId}
                            onChange={(event) => setProjectId(event.target.value)}
                        >
                            <option value="">Select Project</option>
                            {projects.map((project) => (
                                <option key={project.project_id} value={project.project_id}>
                                    {project.project_name || project.project_id}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="work-records-date-grid">
                        <div className="work-records-field">
                            <label htmlFor="work-records-from">From Date</label>
                            <input
                                id="work-records-from"
                                type="date"
                                value={fromDate}
                                max={toDate || undefined}
                                onChange={(event) => setFromDate(event.target.value)}
                            />
                        </div>

                        <div className="work-records-field">
                            <label htmlFor="work-records-to">To Date</label>
                            <input
                                id="work-records-to"
                                type="date"
                                value={toDate}
                                min={fromDate || undefined}
                                onChange={(event) => setToDate(event.target.value)}
                            />
                        </div>
                    </div>

                    <div className="work-records-actions">
                        <button
                            type="button"
                            className="work-records-download"
                            onClick={handleDownload}
                            disabled={downloading || projects.length === 0}
                        >
                            {downloading ? "Generating Excel..." : "Download Excel"}
                        </button>
                    </div>
                </section>
            </div>
        </main>
    );
}
