
import { useEffect, useRef, useState } from "react";
import "../styles/Dashboard.css";
import { Link, useNavigate, useParams } from "react-router-dom";

import API_BASE from "../config/api";

const STATUS_STYLES = {
    Open: "status-pill--open",
    "In Progress": "status-pill--progress",
    Completed: "status-pill--completed",
    Cancelled: "status-pill--cancelled",
};

function StatusPill({ status }) {
    const cls = STATUS_STYLES[status] || "status-pill--open";

    return (
        <span className={`status-pill ${cls}`}>
            {status || "-"}
        </span>
    );
}

export default function WorkOrders() {
    const navigate = useNavigate();
    const { projectId } = useParams();
    const fileInputRef = useRef(null);

    const [selectedFile, setSelectedFile] = useState(null);
    const [uploading, setUploading] = useState(false);
    const [deletingId, setDeletingId] = useState(null);
    const [search, setSearch] = useState("");
    const [workOrders, setWorkOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchWorkOrders = async (signal) => {
        if (!projectId) {
            throw new Error("Project ID is missing.");
        }

        const response = await fetch(
            `${API_BASE}/work-orders/${encodeURIComponent(projectId)}`,
            { signal }
        );

        if (!response.ok) {
            throw new Error("Unable to load work orders.");
        }

        const data = await response.json();

        if (!Array.isArray(data)) {
            throw new Error("Invalid work orders response from server.");
        }

        return data;
    };

    useEffect(() => {
        const controller = new AbortController();

        const loadWorkOrders = async () => {
            try {
                setLoading(true);
                setError("");

                const data = await fetchWorkOrders(controller.signal);

                setWorkOrders(data);
            } catch (err) {
                if (err.name !== "AbortError") {
                    setError(err.message || "Failed to load work orders.");
                    setWorkOrders([]);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        loadWorkOrders();

        return () => {
            controller.abort();
        };
    }, [projectId]);

    const filteredOrders = workOrders.filter((wo) => {
        const query = search.trim().toLowerCase();

        if (!query) return true;

        return (
            String(wo.work_order_number || "").toLowerCase().includes(query) ||
            String(wo.contractor || "").toLowerCase().includes(query) ||
            String(wo.status || "").toLowerCase().includes(query)
        );
    });

    const handleChooseFile = () => {
        if (!uploading) {
            fileInputRef.current?.click();
        }
    };

    const handleFileChange = (event) => {
        const file = event.target.files?.[0] || null;

        if (file && file.type !== "application/pdf" &&
            !file.name.toLowerCase().endsWith(".pdf")) {
            alert("Please select a valid PDF file.");

            event.target.value = "";
            setSelectedFile(null);
            return;
        }

        setSelectedFile(file);
    };

    const handleUpload = async () => {
        if (!selectedFile) {
            alert("Please select a Work Order PDF.");
            return;
        }

        if (uploading) return;

        setUploading(true);

        try {
            const formData = new FormData();
            formData.append("file", selectedFile);

            const response = await fetch(
                `${API_BASE}/upload-work-order/${encodeURIComponent(projectId)}`,
                {
                    method: "POST",
                    body: formData,
                }
            );

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    data.detail ||
                    data.message ||
                    "Work Order upload failed."
                );
            }

            setSelectedFile(null);

            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }

            const orders = await fetchWorkOrders();
            setWorkOrders(orders);

            alert(data.message || "Work Order uploaded successfully.");
        } catch (err) {
            alert(err.message || "Upload failed.");
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (id) => {
        if (!window.confirm("Delete this Work Order?")) return;

        if (deletingId !== null) return;

        setDeletingId(id);

        try {
            const response = await fetch(
                `${API_BASE}/work-orders/${encodeURIComponent(id)}`,
                {
                    method: "DELETE",
                }
            );

            const result = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(
                    result.detail ||
                    result.message ||
                    "Unable to delete work order."
                );
            }

            const orders = await fetchWorkOrders();
            setWorkOrders(orders);

            alert(result.message || "Work Order deleted successfully.");
        } catch (err) {
            alert(err.message || "Delete failed.");
        } finally {
            setDeletingId(null);
        }
    };

    const formatCurrency = (value) => {
        if (value === undefined || value === null || value === "") {
            return "-";
        }

        const number = Number(value);

        if (!Number.isFinite(number)) {
            return "-";
        }

        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 0,
        }).format(number);
    };

    return (
        <div className="dashboard-page">
            <div className="dashboard-topbar">
                <div className="dashboard-topbar__logo">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                        <path
                            d="M3 11L12 4l9 7"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                        <path
                            d="M5 10v9a1 1 0 001 1h12a1 1 0 001-1v-9"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    </svg>
                </div>

                <div className="dashboard-topbar__titles">
                    <span className="dashboard-topbar__title">
                        Srusti Engineers
                    </span>

                    <span className="dashboard-topbar__subtitle">
                        DAILY PROGRESS DASHBOARD
                    </span>
                </div>
            </div>

            <div className="dashboard-header">
                <div className="breadcrumb">
                    <Link to="/">Home</Link>

                    <span className="breadcrumb-sep">›</span>

                    <Link to="/projects">Projects</Link>

                    <span className="breadcrumb-sep">›</span>

                    <span className="breadcrumb-current">
                        Work Orders
                    </span>
                </div>

                <h1 className="page-title">
                    Work Orders
                </h1>

                <p className="page-subtitle">
                    Last updated:{" "}
                    {new Date().toLocaleDateString("en-GB", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                    })}
                </p>
            </div>

            <div className="dashboard-body">
                <div className="card upload-card">
                    <button
                        type="button"
                        className="btn btn-file"
                        onClick={handleChooseFile}
                        disabled={uploading}
                    >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                            <path
                                d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"
                                stroke="currentColor"
                                strokeWidth="2"
                            />
                            <path
                                d="M14 2v6h6"
                                stroke="currentColor"
                                strokeWidth="2"
                            />
                        </svg>
                        Select PDF
                    </button>

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".pdf,application/pdf"
                        onChange={handleFileChange}
                        style={{ display: "none" }}
                    />

                    <span className="upload-filename">
                        {selectedFile
                            ? selectedFile.name
                            : "No file selected"}
                    </span>

                    <div className="upload-divider" />

                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleUpload}
                        disabled={!selectedFile || uploading}
                    >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                            <path
                                d="M12 19V5M5 12l7-7 7 7"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            />
                        </svg>

                        {uploading ? "Uploading..." : "Upload PDF"}
                    </button>
                </div>

                <div className="search-input">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                        <circle
                            cx="11"
                            cy="11"
                            r="7"
                            stroke="currentColor"
                            strokeWidth="2"
                        />
                        <path
                            d="M21 21l-4.35-4.35"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                        />
                    </svg>

                    <input
                        type="text"
                        placeholder="Search by work order, contractor or status..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </div>

                <div className="card">
                    <div className="card-header">
                        <span className="card-header-icon">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                                <rect
                                    x="3"
                                    y="4"
                                    width="18"
                                    height="16"
                                    rx="2"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                />
                                <path
                                    d="M3 9h18"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                />
                            </svg>
                        </span>

                        Existing Work Orders
                    </div>

                    <div className="table-container">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Work Order No</th>
                                    <th>Contractor</th>
                                    <th>Status</th>
                                    <th>Date & Time</th>
                                    <th>Amount</th>
                                    <th>Action</th>
                                </tr>
                            </thead>

                            <tbody>
                                {loading ? (
                                    <tr>
                                        <td colSpan={6} className="table-empty">
                                            Loading work orders...
                                        </td>
                                    </tr>
                                ) : error ? (
                                    <tr>
                                        <td colSpan={6} className="table-empty">
                                            {error}
                                        </td>
                                    </tr>
                                ) : filteredOrders.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="table-empty">
                                            No work orders found.
                                        </td>
                                    </tr>
                                ) : (
                                    filteredOrders.map((wo, index) => (
                                        <tr key={wo.id || wo.work_order_number || index}>
                                            <td className="cell-strong">
                                                {wo.work_order_number || "-"}
                                            </td>

                                            <td>
                                                {wo.contractor || "-"}
                                            </td>

                                            <td>
                                                <StatusPill status={wo.status} />
                                            </td>

                                            <td>
                                                {wo.work_order_date || "-"}
                                            </td>

                                            <td>
                                                {formatCurrency(wo.total_amount)}
                                            </td>

                                            <td>
                                                <div className="col-actions">
                                                    <button
                                                        type="button"
                                                        className="btn btn-secondary btn-sm"
                                                        onClick={() =>
                                                            navigate(
                                                                `/work-orders/${projectId}/${wo.id}`
                                                            )
                                                        }
                                                    >
                                                        View
                                                    </button>

                                                    <button
                                                        type="button"
                                                        className="btn btn-danger btn-sm"
                                                        disabled={deletingId !== null}
                                                        onClick={() =>
                                                            handleDelete(wo.id)
                                                        }
                                                    >
                                                        {deletingId === wo.id
                                                            ? "Deleting..."
                                                            : "Delete"}
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}
