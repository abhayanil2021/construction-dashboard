
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import "../styles/Dashboard.css";

import API_BASE from "../config/api";

const STATUS_STYLES = {
    Open: "status-pill--open",
    "In Progress": "status-pill--progress",
    Completed: "status-pill--completed",
    Cancelled: "status-pill--cancelled",
    Generated: "status-pill--open",
    Approved: "status-pill--completed",
    Rejected: "status-pill--cancelled",
};

function StatusPill({ status }) {
    const cls = STATUS_STYLES[status] || "status-pill--open";

    return (
        <span className={`status-pill ${cls}`}>
            {status || "-"}
        </span>
    );
}

export default function ViewWorkOrder() {
    const { projectId, workOrderId } = useParams();
    const navigate = useNavigate();

    const [workOrder, setWorkOrder] = useState(null);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const controller = new AbortController();

        const loadWorkOrder = async () => {
            if (!workOrderId) {
                setError("Work order ID is missing.");
                setLoading(false);
                return;
            }

            try {
                setLoading(true);
                setError("");

                const response = await fetch(
                    `${API_BASE}/generated-work-order/${encodeURIComponent(workOrderId)}`,
                    { signal: controller.signal }
                );

                if (!response.ok) {
                    throw new Error("Failed to load work order details.");
                }

                const data = await response.json();

                setWorkOrder(data.header || {});
                setItems(Array.isArray(data.items) ? data.items : []);
            } catch (err) {
                if (err.name !== "AbortError") {
                    setError(
                        err.message || "Could not load work order details."
                    );
                    setWorkOrder(null);
                    setItems([]);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        loadWorkOrder();

        return () => {
            controller.abort();
        };
    }, [workOrderId]);

    const formatCurrency = (value) => {
        if (value === undefined || value === null || value === "") {
            return "-";
        }

        const number = Number(value);

        if (Number.isNaN(number)) {
            return "-";
        }

        return new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 0,
        }).format(number);
    };

    const openMaterialConsumption = () => {
        window.open(
            `/material-consumption/${projectId}/${workOrderId}`,
            "_blank",
            "noopener,noreferrer"
        );
    };

    const openRunningBills = () => {
        navigate(`/running-bills/${projectId}/${workOrderId}`);
    };

    const styles = {
        page: {
            width: "100%",
            minWidth: 0,
            maxWidth: "100%",
            overflowX: "hidden",
            boxSizing: "border-box",
        },
        body: {
            width: "100%",
            maxWidth: "1200px",
            margin: "0 auto",
            display: "flex",
            flexDirection: "column",
            gap: "24px",
            boxSizing: "border-box",
        },
        infoGrid: {
            width: "100%",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: "20px",
            boxSizing: "border-box",
        },
        card: {
            width: "100%",
            maxWidth: "100%",
            minWidth: 0,
            boxSizing: "border-box",
        },
        actions: {
            width: "100%",
            display: "flex",
            flexWrap: "wrap",
            gap: "12px",
        },
        tableContainer: {
            width: "100%",
            maxWidth: "100%",
            overflowX: "auto",
            boxSizing: "border-box",
        },
        table: {
            width: "100%",
            minWidth: "700px",
        },
        error: {
            color: "#b91c1c",
            padding: "20px",
            background: "#fef2f2",
            borderRadius: "8px",
            marginTop: "20px",
        },
    };

    if (loading) {
        return (
            <div className="dashboard-page view-work-order-page">
                <div className="dashboard-topbar">
                    <div className="dashboard-topbar__logo">🏗️</div>

                    <div className="dashboard-topbar__titles">
                        <span className="dashboard-topbar__title">
                            Srusti Engineers
                        </span>

                        <span className="dashboard-topbar__subtitle">
                            DAILY PROGRESS DASHBOARD
                        </span>
                    </div>
                </div>

                <div className="dashboard-body">
                    <div className="card">
                        <div className="table-empty">
                            Loading work order...
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    if (error || !workOrder) {
        return (
            <div className="dashboard-page view-work-order-page">
                <div className="dashboard-topbar">
                    <div className="dashboard-topbar__logo">🏗️</div>

                    <div className="dashboard-topbar__titles">
                        <span className="dashboard-topbar__title">
                            Srusti Engineers
                        </span>

                        <span className="dashboard-topbar__subtitle">
                            DAILY PROGRESS DASHBOARD
                        </span>
                    </div>
                </div>

                <div className="dashboard-body">
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => navigate(`/work-orders/${projectId}`)}
                    >
                        ← Back to Work Orders
                    </button>

                    <div style={styles.error}>
                        {error || "Work order not found."}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="dashboard-page view-work-order-page" style={styles.page}>
            <div className="dashboard-topbar">
                <div className="dashboard-topbar__logo">🏗️</div>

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

                    <Link to={`/work-orders/${projectId}`}>
                        Work Orders
                    </Link>

                    <span className="breadcrumb-sep">›</span>

                    <span className="breadcrumb-current">View</span>
                </div>

                <h1 className="page-title">
                    Work Order Details
                </h1>

                <p className="page-subtitle">
                    {workOrder.work_order_number || workOrderId}
                </p>
            </div>

            <div className="dashboard-body view-work-order-body" style={styles.body}>
                <div className="page-actions">
                    <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => navigate(`/work-orders/${projectId}`)}
                    >
                        ← Back
                    </button>
                </div>

                <div className="card" style={styles.card}>
                    <div className="card-header">
                        Work Order Information
                    </div>

                    <div className="info-grid" style={styles.infoGrid}>
                        <div className="info-item">
                            <span className="info-item__label">
                                Project
                            </span>

                            <span className="info-item__value">
                                {workOrder.project_name || "-"}
                            </span>
                        </div>

                        <div className="info-item">
                            <span className="info-item__label">
                                Work Order No
                            </span>

                            <span className="info-item__value">
                                {workOrder.work_order_number || "-"}
                            </span>
                        </div>

                        <div className="info-item">
                            <span className="info-item__label">
                                Contractor
                            </span>

                            <span className="info-item__value">
                                {workOrder.contractor ||
                                    workOrder.contractor_name ||
                                    "-"}
                            </span>
                        </div>

                        <div className="info-item">
                            <span className="info-item__label">
                                Phone
                            </span>

                            <span className="info-item__value">
                                {workOrder.phone || "-"}
                            </span>
                        </div>

                        <div className="info-item">
                            <span className="info-item__label">
                                Status
                            </span>

                            <span className="info-item__value">
                                <StatusPill status={workOrder.status} />
                            </span>
                        </div>

                        <div className="info-item">
                            <span className="info-item__label">
                                Date
                            </span>

                            <span className="info-item__value">
                                {workOrder.work_order_date ||
                                    workOrder.start_date ||
                                    "-"}
                            </span>
                        </div>

                        <div className="info-item">
                            <span className="info-item__label">
                                Total Amount
                            </span>

                            <span className="info-item__value">
                                {formatCurrency(workOrder.total_amount)}
                            </span>
                        </div>
                    </div>
                </div>

                <div style={styles.actions}>
                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={openMaterialConsumption}
                        style={{
                            background: "#f59e0b",
                            borderColor: "#f59e0b",
                        }}
                    >
                        📦 Material Consumption ↗
                    </button>

                    <button
                        type="button"
                        className="btn btn-primary"
                        onClick={openRunningBills}
                    >
                        Running Bills
                    </button>
                </div>

                <div className="card" style={styles.card}>
                    <div className="card-header">
                        Work Order Items
                    </div>

                    <div
                        className="table-container"
                        style={styles.tableContainer}
                    >
                        <table className="data-table" style={styles.table}>
                            <thead>
                                <tr>
                                    <th>SI</th>
                                    <th>Description</th>
                                    <th>Quantity</th>
                                    <th>Unit</th>
                                    <th>BOQ Rate</th>
                                </tr>
                            </thead>

                            <tbody>
                                {items.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="table-empty">
                                            No work order items found.
                                        </td>
                                    </tr>
                                ) : (
                                    items.map((item, index) => (
                                        <tr key={item.id || index}>
                                            <td>
                                                {item.sl_no || index + 1}
                                            </td>

                                            <td className="cell-strong">
                                                {item.description ||
                                                    item.task_name ||
                                                    "-"}
                                            </td>

                                            <td>
                                                {item.quantity ??
                                                    item.qty ??
                                                    "-"}
                                            </td>

                                            <td>
                                                {item.unit || "-"}
                                            </td>

                                            <td>
                                                {formatCurrency(
                                                    item.boq_rate ?? item.rate
                                                )}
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
