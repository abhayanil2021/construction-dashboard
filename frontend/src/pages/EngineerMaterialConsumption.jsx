import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import API_BASE from "../config/api";

export default function EngineerMaterialConsumption() {
    const navigate = useNavigate();

    const [workOrders, setWorkOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const loadApprovedWorkOrders = useCallback(async () => {
        try {
            setLoading(true);
            setError("");

            const response = await fetch(
                `${API_BASE}/generated-work-orders`
            );

            // Read as text first so a non-JSON server error does not hide
            // the actual HTTP status behind a JSON parsing exception.
            const responseText = await response.text();
            let data = null;

            if (responseText) {
                try {
                    data = JSON.parse(responseText);
                } catch {
                    throw new Error(
                        `The server returned an unreadable response (HTTP ${response.status}).`
                    );
                }
            }

            if (!response.ok) {
                const detail =
                    data && typeof data === "object"
                        ? data.detail || data.message
                        : null;

                throw new Error(
                    detail ||
                    `Failed to load work orders (HTTP ${response.status}).`
                );
            }

            if (!Array.isArray(data)) {
                throw new Error(
                    "The work-orders API did not return a list. Check GET /generated-work-orders in the backend."
                );
            }

            const approvedOrders = data.filter((order) => {
                const status = String(order?.status ?? "")
                    .trim()
                    .toLowerCase();

                return status === "approved";
            });

            setWorkOrders(approvedOrders);
        } catch (err) {
            console.error("Failed to load approved work orders:", err);
            setWorkOrders([]);
            setError(
                err instanceof Error
                    ? err.message
                    : "Failed to load approved work orders."
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadApprovedWorkOrders();
    }, [loadApprovedWorkOrders]);

    const openMaterialConsumption = (workOrder) => {
        if (!workOrder?.project_id || workOrder?.id == null) {
            setError(
                "This work order is missing its project ID or work-order ID. Please check the work-order record."
            );
            return;
        }

        const projectId = encodeURIComponent(workOrder.project_id);
        const workOrderId = encodeURIComponent(workOrder.id);
        const targetUrl =
            `/work-orders/${projectId}/${workOrderId}/material`;

        // Open directly from the click handler so browsers do not block it.
        window.open(targetUrl, "_blank", "noopener,noreferrer");
    };
    return (
        <div
            style={{
                minHeight: "100vh",
                background: "#f1f5f9",
                fontFamily: "Inter, sans-serif",
                padding: "40px",
                boxSizing: "border-box",
            }}
        >
            <div
                style={{
                    maxWidth: "1200px",
                    margin: "0 auto",
                }}
            >

                <button
                    type="button"
                    onClick={() =>
                        navigate("/engineer")
                    }
                    style={{
                        padding: "10px 18px",
                        background: "#e2e8f0",
                        color: "#334155",
                        border: "none",
                        borderRadius: "6px",
                        cursor: "pointer",
                        fontWeight: 600,
                        marginBottom: "25px",
                    }}
                >
                    ← Back to Dashboard
                </button>

                <div
                    style={{
                        background: "#0f172a",
                        color: "white",
                        padding: "30px",
                        borderRadius: "10px",
                        marginBottom: "25px",
                    }}
                >
                    <h1
                        style={{
                            margin: 0,
                            fontSize: "32px",
                        }}
                    >
                        Material Consumption
                    </h1>

                    <p
                        style={{
                            marginTop: "10px",
                            marginBottom: 0,
                            color: "#cbd5e1",
                            fontSize: "17px",
                        }}
                    >
                        Select an approved work order
                        to record material consumption.
                    </p>
                </div>

                {loading && (
                    <div
                        style={{
                            background: "white",
                            padding: "30px",
                            borderRadius: "10px",
                            border: "1px solid #e2e8f0",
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
                            color: "#991b1b",
                            padding: "18px",
                            borderRadius: "8px",
                            marginBottom: "20px",
                        }}
                    >
                        {error}

                        <button
                            type="button"
                            onClick={loadApprovedWorkOrders}
                            style={{
                                marginLeft: "15px",
                                padding: "8px 14px",
                                border: "none",
                                borderRadius: "5px",
                                background: "#991b1b",
                                color: "white",
                                cursor: "pointer",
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
                                borderRadius: "10px",
                                border: "1px solid #e2e8f0",
                                textAlign: "center",
                            }}
                        >
                            <h2
                                style={{
                                    marginTop: 0,
                                    color: "#1e293b",
                                }}
                            >
                                No Approved Work Orders
                            </h2>

                            <p
                                style={{
                                    color: "#64748b",
                                    fontSize: "16px",
                                }}
                            >
                                Approved work orders will
                                appear here for material
                                consumption entry.
                            </p>
                        </div>
                    )}

                {!loading &&
                    !error &&
                    workOrders.length > 0 && (
                        <div
                            style={{
                                background: "white",
                                borderRadius: "10px",
                                border: "1px solid #e2e8f0",
                                overflow: "hidden",
                            }}
                        >
                            <div
                                style={{
                                    padding: "25px",
                                    borderBottom:
                                        "1px solid #e2e8f0",
                                }}
                            >
                                <h2
                                    style={{
                                        margin: 0,
                                        color: "#1e293b",
                                    }}
                                >
                                    Approved Work Orders
                                </h2>

                                <p
                                    style={{
                                        marginBottom: 0,
                                        color: "#64748b",
                                    }}
                                >
                                    Choose the work order
                                    for which you want to
                                    record consumption.
                                </p>
                            </div>

                            <div
                                style={{
                                    overflowX: "auto",
                                }}
                            >
                                <table
                                    style={{
                                        width: "100%",
                                        borderCollapse:
                                            "collapse",
                                    }}
                                >
                                    <thead>
                                        <tr>
                                            <th
                                                style={{
                                                    padding:
                                                        "15px",
                                                    textAlign:
                                                        "left",
                                                    background:
                                                        "#f8fafc",
                                                    borderBottom:
                                                        "1px solid #e2e8f0",
                                                }}
                                            >
                                                Work Order
                                            </th>

                                            <th
                                                style={{
                                                    padding:
                                                        "15px",
                                                    textAlign:
                                                        "left",
                                                    background:
                                                        "#f8fafc",
                                                    borderBottom:
                                                        "1px solid #e2e8f0",
                                                }}
                                            >
                                                Project
                                            </th>

                                            <th
                                                style={{
                                                    padding:
                                                        "15px",
                                                    textAlign:
                                                        "left",
                                                    background:
                                                        "#f8fafc",
                                                    borderBottom:
                                                        "1px solid #e2e8f0",
                                                }}
                                            >
                                                Contractor
                                            </th>

                                            <th
                                                style={{
                                                    padding:
                                                        "15px",
                                                    textAlign:
                                                        "left",
                                                    background:
                                                        "#f8fafc",
                                                    borderBottom:
                                                        "1px solid #e2e8f0",
                                                }}
                                            >
                                                Duration
                                            </th>

                                            <th
                                                style={{
                                                    padding:
                                                        "15px",
                                                    textAlign:
                                                        "center",
                                                    background:
                                                        "#f8fafc",
                                                    borderBottom:
                                                        "1px solid #e2e8f0",
                                                }}
                                            >
                                                Status
                                            </th>

                                            <th
                                                style={{
                                                    padding:
                                                        "15px",
                                                    textAlign:
                                                        "center",
                                                    background:
                                                        "#f8fafc",
                                                    borderBottom:
                                                        "1px solid #e2e8f0",
                                                }}
                                            >
                                                Action
                                            </th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {workOrders.map(
                                            (workOrder) => (
                                                <tr
                                                    key={
                                                        workOrder.id
                                                    }
                                                >
                                                    <td
                                                        style={{
                                                            padding:
                                                                "15px",
                                                            borderBottom:
                                                                "1px solid #e2e8f0",
                                                            fontWeight:
                                                                600,
                                                        }}
                                                    >
                                                        WO-
                                                        {
                                                            workOrder.id
                                                        }
                                                    </td>

                                                    <td
                                                        style={{
                                                            padding:
                                                                "15px",
                                                            borderBottom:
                                                                "1px solid #e2e8f0",
                                                        }}
                                                    >
                                                        {
                                                            workOrder.project_id
                                                        }
                                                    </td>

                                                    <td
                                                        style={{
                                                            padding:
                                                                "15px",
                                                            borderBottom:
                                                                "1px solid #e2e8f0",
                                                        }}
                                                    >
                                                        {
                                                            workOrder.contractor_name
                                                        }
                                                    </td>

                                                    <td
                                                        style={{
                                                            padding:
                                                                "15px",
                                                            borderBottom:
                                                                "1px solid #e2e8f0",
                                                        }}
                                                    >
                                                        {
                                                            workOrder.duration
                                                        }
                                                    </td>

                                                    <td
                                                        style={{
                                                            padding:
                                                                "15px",
                                                            borderBottom:
                                                                "1px solid #e2e8f0",
                                                            textAlign:
                                                                "center",
                                                        }}
                                                    >
                                                        <span
                                                            style={{
                                                                display:
                                                                    "inline-block",
                                                                padding:
                                                                    "6px 12px",
                                                                background:
                                                                    "#dcfce7",
                                                                color:
                                                                    "#166534",
                                                                borderRadius:
                                                                    "20px",
                                                                fontWeight:
                                                                    600,
                                                                fontSize:
                                                                    "14px",
                                                            }}
                                                        >
                                                            Approved
                                                        </span>
                                                    </td>

                                                    <td
                                                        style={{
                                                            padding:
                                                                "15px",
                                                            borderBottom:
                                                                "1px solid #e2e8f0",
                                                            textAlign:
                                                                "center",
                                                        }}
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openMaterialConsumption(
                                                                    workOrder
                                                                )
                                                            }
                                                            style={{
                                                                padding:
                                                                    "10px 18px",
                                                                background:
                                                                    "#f59e0b",
                                                                color:
                                                                    "white",
                                                                border:
                                                                    "none",
                                                                borderRadius:
                                                                    "6px",
                                                                cursor:
                                                                    "pointer",
                                                                fontWeight:
                                                                    600,
                                                            }}
                                                        >
                                                            Enter Consumption →
                                                        </button>
                                                    </td>
                                                </tr>
                                            )
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
            </div>
        </div>
    );
}
