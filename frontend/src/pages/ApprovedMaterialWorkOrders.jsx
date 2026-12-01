import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_BASE = "http://127.0.0.1:8000";

export default function ApprovedMaterialWorkOrders() {
    const navigate = useNavigate();

    const [workOrders, setWorkOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchWorkOrders = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await fetch(
                `${API_BASE}/site-engineer/approved-work-orders`
            );

            if (!response.ok) {
                throw new Error("Failed to fetch approved work orders");
            }

            const data = await response.json();
            setWorkOrders(data);
        } catch (err) {
            console.error(err);
            setError(err.message || "Failed to fetch work orders");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchWorkOrders();
    }, []);
const handleDelete = async (workOrderId) => {
    const confirmed = window.confirm(
        "Are you sure you want to delete this work order?"
    );

    if (!confirmed) return;

    try {
        const response = await fetch(
           `${API_BASE}/generated-work-order/${workOrderId}`,
            {
                method: "DELETE",
            }
        );

        if (!response.ok) {
            throw new Error("Failed to delete work order");
        }

        setWorkOrders((prev) =>
            prev.filter((order) => order.id !== workOrderId)
        );

        alert("Work order deleted successfully.");
    } catch (error) {
        console.error("Delete error:", error);
        alert("Failed to delete work order.");
    }
};

    return (
        <div
            style={{
                minHeight: "100vh",
                background: "#f1f5f9",
                padding: "40px 20px",
            }}
        >
            <div
                style={{
                    maxWidth: "1100px",
                    margin: "0 auto",
                }}
            >
                
                <button
                    onClick={() => navigate("/engineer")}
                    style={{
                        padding: "10px 18px",
                        border: "none",
                        borderRadius: "7px",
                        background: "#e2e8f0",
                        color: "#0f172a",
                        fontWeight: 600,
                        cursor: "pointer",
                        marginBottom: "25px",
                    }}
                >
                    ← Back to Dashboard
                </button>

                <div
                    style={{
                        background: "#0f172a",
                        color: "white",
                        borderRadius: "12px",
                        padding: "30px",
                        textAlign: "center",
                        marginBottom: "25px",
                    }}
                >
                    <h1
                        style={{
                            margin: "0 0 10px",
                            fontSize: "32px",
                        }}
                    >
                        Material Consumption
                    </h1>

                    <p
                        style={{
                            margin: 0,
                            fontSize: "17px",
                            color: "#cbd5e1",
                        }}
                    >
                        Select an approved work order to record material
                        consumption.
                    </p>
                </div>

                {loading && (
                    <div
                        style={{
                            background: "white",
                            padding: "30px",
                            borderRadius: "12px",
                            textAlign: "center",
                        }}
                    >
                        Loading approved work orders...
                    </div>
                )}

                {!loading && error && (
                    <div
                        style={{
                            background: "#fee2e2",
                            color: "#b91c1c",
                            padding: "20px",
                            borderRadius: "10px",
                            textAlign: "center",
                        }}
                    >
                        <div style={{ marginBottom: "12px" }}>
                            {error}
                        </div>

                        <button
                            onClick={fetchWorkOrders}
                            style={{
                                padding: "9px 16px",
                                border: "none",
                                borderRadius: "6px",
                                background: "#b91c1c",
                                color: "white",
                                cursor: "pointer",
                                fontWeight: 600,
                            }}
                        >
                            Retry
                        </button>
                    </div>
                )}

                {!loading &&
                    !error &&
                    workOrders.length === 0 && (
                        <div
                            style={{
                                background: "white",
                                padding: "40px",
                                borderRadius: "12px",
                                textAlign: "center",
                                color: "#64748b",
                            }}
                        >
                            <h2 style={{ color: "#0f172a" }}>
                                No Approved Work Orders
                            </h2>

                            <p>
                                There are currently no approved work orders
                                available for material consumption.
                            </p>
                        </div>
                    )}

                {!loading &&
                    !error &&
                    workOrders.map((workOrder) => (
                        <div
                            key={workOrder.id}
                            style={{
                                background: "white",
                                borderRadius: "12px",
                                padding: "25px",
                                marginBottom: "18px",
                                border: "1px solid #e2e8f0",
                                boxShadow:
                                    "0 2px 8px rgba(15, 23, 42, 0.06)",
                            }}
                        >
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    gap: "20px",
                                    flexWrap: "wrap",
                                }}
                            >
                                <div>
                                    <h2
                                        style={{
                                            margin: "0 0 12px",
                                            color: "#0f172a",
                                        }}
                                    >
                                        Work Order #{workOrder.id}
                                    </h2>

                                    <p
                                        style={{
                                            margin: "6px 0",
                                            color: "#475569",
                                        }}
                                    >
                                        <strong>Project:</strong>{" "}
                                        {workOrder.project_id}
                                    </p>

                                    <p
                                        style={{
                                            margin: "6px 0",
                                            color: "#475569",
                                        }}
                                    >
                                        <strong>Contractor:</strong>{" "}
                                        {workOrder.contractor_name}
                                    </p>

                                    <p
                                        style={{
                                            margin: "6px 0",
                                            color: "#475569",
                                        }}
                                    >
                                        <strong>Rate:</strong> ₹
                                        {Number(
                                            workOrder.rate || 0
                                        ).toLocaleString("en-IN")}
                                    </p>

                                    <span
                                        style={{
                                            display: "inline-block",
                                            marginTop: "8px",
                                            padding: "5px 12px",
                                            borderRadius: "20px",
                                            background: "#dcfce7",
                                            color: "#166534",
                                            fontWeight: 600,
                                            fontSize: "14px",
                                        }}
                                    >
                                        {workOrder.status}
                                    </span>
                                </div>

                                <div
    style={{
        display: "flex",
        gap: "12px",
        alignItems: "center",
    }}
>
    <button
        onClick={() =>
            navigate(
    `/work-orders/${workOrder.project_id}/${workOrder.id}/material`
)
        }
        style={{
            padding: "14px 25px",
            background: "#f59e0b",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: "16px",
        }}
    >
        Record Consumption →
    </button>

    <button
        onClick={() => handleDelete(workOrder.id)}
        style={{
            padding: "14px 22px",
            background: "#dc2626",
            color: "white",
            border: "none",
            borderRadius: "8px",
            cursor: "pointer",
            fontWeight: 600,
            fontSize: "16px",
        }}
    >
        Delete
    </button>
</div>
                            </div>
                        </div>
                    ))}
            </div>
        </div>
    );
}
