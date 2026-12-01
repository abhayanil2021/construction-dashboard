import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_BASE = "http://127.0.0.1:8000";

export default function EngineerMaterialConsumption() {
    const navigate = useNavigate();

    const [workOrders, setWorkOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        loadApprovedWorkOrders();
    }, []);

    const loadApprovedWorkOrders = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await fetch(
                `${API_BASE}/generated-work-orders`
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.detail ||
                    "Failed to load work orders."
                );
            }

            const approvedOrders = Array.isArray(data)
                ? data.filter(
                      (order) =>
                          order.status === "Approved"
                  )
                : [];

            setWorkOrders(approvedOrders);
        } catch (err) {
            console.error(err);

            setError(
                err.message ||
                "Failed to load approved work orders."
            );
        } finally {
            setLoading(false);
        }
    };

    const openMaterialConsumption = (workOrder) => {
        if (!workOrder) {
            return;
        }

        window.open(
            `/work-orders/${workOrder.project_id}/${workOrder.id}/material`,
            "_blank"
        );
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
