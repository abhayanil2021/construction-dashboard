import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

const API_BASE = "http://127.0.0.1:8000";

const thStyle = {
    padding: "12px",
    textAlign: "left",
    background: "#f1f5f9",
    border: "1px solid #cbd5e1",
    fontWeight: "600",
};

const tdStyle = {
    padding: "12px",
    border: "1px solid #cbd5e1",
    verticalAlign: "top",
};

const formatEntryTime = (createdAt) => {
    if (!createdAt) return "-";

    const normalized = String(createdAt).includes("T")
        ? String(createdAt)
        : `${String(createdAt).replace(" ", "T")}Z`;
    const parsed = new Date(normalized);

    if (Number.isNaN(parsed.getTime())) return String(createdAt);

    return parsed.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
    });
};

const actionButtonStyle = {
    width: "40px",
    height: "40px",
    border: "none",
    borderRadius: "5px",
    color: "white",
    fontSize: "24px",
    cursor: "pointer",
    fontWeight: 600,
};

export default function EngineerWorkOrders() {
    const navigate = useNavigate();
    const { workOrderId } = useParams();

    const [workOrders, setWorkOrders] = useState([]);
    const [selectedWorkOrder, setSelectedWorkOrder] = useState(null);
    const [approvedWorkOrders, setApprovedWorkOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [rejecting, setRejecting] = useState(false);
    const [rejectionReason, setRejectionReason] = useState("");

    const [skilledWorkers, setSkilledWorkers] = useState(0);
    const [unskilledWorkers, setUnskilledWorkers] = useState(0);
    const [semiSkilledWorkers, setSemiSkilledWorkers] = useState(0);
    const [areaProgress, setAreaProgress] = useState([]);
const [areaProgressLoading, setAreaProgressLoading] = useState(false);
const [areaDate, setAreaDate] = useState(
    new Date().toISOString().split("T")[0]
);
const [areaValue, setAreaValue] = useState({});
const [areaRemark, setAreaRemark] = useState({});
    const [showRemark, setShowRemark] = useState(false);
const [remark, setRemark] = useState("");
const [materials, setMaterials] = useState([]);
const [selectedMaterials, setSelectedMaterials] = useState([]);
const [materialsLoading, setMaterialsLoading] = useState(false);

   useEffect(() => {
    if (workOrderId) {
        fetchWorkOrder(workOrderId);
    } else {
        fetchPendingWorkOrders();
        fetchApprovedWorkOrders();
    }
}, [workOrderId]);
    const fetchPendingWorkOrders = async () => {
        try {
            setLoading(true);
            setError("");

            let response = await fetch(
                `${API_BASE}/site-engineer/pending-work-orders`
            );

            let data = await response.json();

            if (response.status === 404) {
                response = await fetch(`${API_BASE}/generated-work-orders`);
                data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.detail || "Failed to load work orders."
                    );
                }

                data = Array.isArray(data)
                    ? data.filter((order) =>
                        String(order.status || "").toLowerCase() ===
                        "pending approval"
                    )
                    : [];
            } else if (!response.ok) {
                throw new Error(
                    data.detail || "Failed to load pending work orders."
                );
            }

            setWorkOrders(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error(err);
            setError(err.message || "Failed to load work orders.");
        } finally {
            setLoading(false);
        }
    };

    const fetchApprovedWorkOrders = async () => {
    try {
        let response = await fetch(
            `${API_BASE}/site-engineer/approved-work-orders`
        );

        let data = await response.json();

        if (response.status === 404) {
            response = await fetch(`${API_BASE}/generated-work-orders`);
            data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.detail || "Failed to load approved work orders."
                );
            }

            data = Array.isArray(data)
                ? data.filter((order) =>
                    String(order.status || "").toLowerCase() === "approved"
                )
                : [];
        } else if (!response.ok) {
            throw new Error(
                data.detail || "Failed to load approved work orders."
            );
        }

        setApprovedWorkOrders(Array.isArray(data) ? data : []);
    } catch (err) {
        console.error(err);
        setError(
            err.message || "Failed to load approved work orders."
        );
    }
};

    const fetchWorkOrder = async (id) => {
        try {
            setLoading(true);
            setError("");

            const response = await fetch(
                `${API_BASE}/generated-work-order/${id}`
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.detail || "Failed to load work order."
                );
            }

            const header = data.header || {};
            const loadedMaterials = data.materials || [];

            setSelectedWorkOrder({
                ...header,
                items: data.items || [],
                materials: loadedMaterials,
            });

            setSelectedMaterials(
                loadedMaterials.map((material) => ({
                    id: material.material_id ?? material.id,
                    name:
                        material.name ??
                        material.material_name ??
                        "Unknown Material",
                    unit: material.unit ?? "",
                    quantity: Number(material.quantity) || 0,
                }))
            );

            setSkilledWorkers(
                Number(
                    header.skilled_workers ??
                        header.skilled_worker_count ??
                        0
                ) || 0
            );

            setUnskilledWorkers(
                Number(
                    header.unskilled_workers ??
                        header.unskilled_worker_count ??
                        0
                ) || 0
            );
         
fetchAreaProgress(id);
        } catch (err) {
            console.error(err);
            setError(err.message || "Failed to load work order.");
        } finally {
            setLoading(false);
        }
    };

const fetchAreaProgress = async (id) => {
    try {
        setAreaProgressLoading(true);

        const response = await fetch(
            `${API_BASE}/work-orders/${id}/area-progress`
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail || "Failed to load area progress."
            );
        }

        setAreaProgress(Array.isArray(data) ? data : []);
    } catch (err) {
        console.error("LOAD AREA PROGRESS ERROR:", err);

        setError((previous) =>
            previous ||
            err.message ||
            "Failed to load area progress."
        );
    } finally {
        setAreaProgressLoading(false);
    }
};

const handleAreaValueChange = (itemId, value) => {
    if (value === "") {
        setAreaValue((previous) => ({
            ...previous,
            [itemId]: "",
        }));
        return;
    }

    const numberValue = Number(value);

    if (Number.isNaN(numberValue) || numberValue < 0) {
        return;
    }

    setAreaValue((previous) => ({
        ...previous,
        [itemId]: value,
    }));
};

const handleAreaRemarkChange = (itemId, value) => {
    setAreaRemark((previous) => ({
        ...previous,
        [itemId]: value,
    }));
};

const getAreaProgressForItem = (itemId) => {
    return areaProgress.filter(
        (entry) =>
            Number(entry.generated_work_order_item_id) ===
            Number(itemId)
    );
};

const getTotalAreaCovered = (itemId) => {
    return getAreaProgressForItem(itemId).reduce(
        (total, entry) =>
            total + Number(entry.area_covered || 0),
        0
    );
};

const saveAreaProgress = async (item) => {
    const rawValue = areaValue[item.id];

    if (
        rawValue === undefined ||
        rawValue === "" ||
        Number(rawValue) <= 0
    ) {
        setError("Please enter today's Area Covered.");
        return;
    }

    const dailyArea = Number(rawValue);
    const totalArea = Number(item.quantity || 0);
    const alreadyCovered = getTotalAreaCovered(item.id);
    const remainingArea = totalArea - alreadyCovered;

    if (dailyArea > remainingArea) {
        setError(
            `Area Covered cannot exceed the remaining area. Remaining area for BOQ ${item.sl_no || "-"} is ${remainingArea.toLocaleString(
                "en-IN",
                {
                    maximumFractionDigits: 2,
                }
            )} ${item.unit || ""}.`
        );
        return;
    }

    try {
        setError("");

        const response = await fetch(
            `${API_BASE}/work-orders/${selectedWorkOrder.id}/area-progress`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    generated_work_order_item_id: item.id,
                    entry_date: areaDate,
                    area_covered: dailyArea,
                    remarks: areaRemark[item.id] || "",
                }),
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail || "Failed to save area progress."
            );
        }

        await fetchAreaProgress(selectedWorkOrder.id);

        setAreaValue((previous) => ({
            ...previous,
            [item.id]: "",
        }));

        setAreaRemark((previous) => ({
            ...previous,
            [item.id]: "",
        }));

        alert("Daily area progress added successfully.");
    } catch (err) {
        console.error("SAVE AREA PROGRESS ERROR:", err);

        setError(
            err.message || "Failed to save area progress."
        );
    }
};

const deleteAreaProgress = async (entryId) => {
    if (!window.confirm("Delete this area progress entry?")) {
        return;
    }

    try {
        setError("");

        const response = await fetch(
            `${API_BASE}/work-orders/area-progress/${entryId}`,
            {
                method: "DELETE",
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail || "Failed to delete area progress."
            );
        }

        await fetchAreaProgress(selectedWorkOrder.id);
    } catch (err) {
        console.error("DELETE AREA PROGRESS ERROR:", err);

        setError(
            err.message || "Failed to delete area progress."
        );
    }
};

    useEffect(() => {
        const loadMaterials = async () => {
            try {
                setMaterialsLoading(true);

                const response = await fetch(`${API_BASE}/materials`);
                const data = await response.json();

                if (!response.ok) {
                    
                    setMaterials([]);
                    return;
                }

                setMaterials(Array.isArray(data) ? data : []);
            } catch (err) {
                console.error("LOAD MATERIALS ERROR:", err);
                setError((previous) =>
                    previous ||
                    err.message ||
                    "Failed to load materials."
                );
            } finally {
                setMaterialsLoading(false);
            }
        };

        loadMaterials();
    }, []);

    const addMaterial = (event) => {
        const materialId = Number(event.target.value);

        if (!materialId) {
            return;
        }

        const material = materials.find(
            (item) => Number(item.id) === materialId
        );

        if (!material) {
            return;
        }

        const alreadyAdded = selectedMaterials.some(
            (item) => Number(item.id) === materialId
        );

        if (alreadyAdded) {
            alert("This material has already been added.");
            event.target.value = "";
            return;
        }

        setSelectedMaterials((previous) => [
            ...previous,
            {
                id: material.id,
                name: material.name,
                unit: material.unit,
                quantity: 0,
            },
        ]);

        event.target.value = "";
    };

    const increaseMaterialQuantity = (id) => {
        setSelectedMaterials((previous) =>
            previous.map((material) =>
                material.id === id
                    ? {
                          ...material,
                          quantity:
                              Number(material.quantity || 0) + 1,
                      }
                    : material
            )
        );
    };

    const decreaseMaterialQuantity = (id) => {
        setSelectedMaterials((previous) =>
            previous.map((material) =>
                material.id === id
                    ? {
                          ...material,
                          quantity: Math.max(
                              0,
                              Number(material.quantity || 0) - 1
                          ),
                      }
                    : material
            )
        );
    };

    const updateMaterialQuantity = (id, value) => {
        if (value === "") {
            setSelectedMaterials((previous) =>
                previous.map((material) =>
                    material.id === id
                        ? { ...material, quantity: 0 }
                        : material
                )
            );
            return;
        }

        const quantity = Number(value);

        if (Number.isNaN(quantity) || quantity < 0) {
            return;
        }

        setSelectedMaterials((previous) =>
            previous.map((material) =>
                material.id === id
                    ? { ...material, quantity }
                    : material
            )
        );
    };

    const increaseSkilledWorkers = () => {
        setSkilledWorkers((previous) => previous + 1);
    };

    const decreaseSkilledWorkers = () => {
        setSkilledWorkers((previous) => Math.max(0, previous - 1));
    };

    const increaseUnskilledWorkers = () => {
        setUnskilledWorkers((previous) => previous + 1);
    };

    const decreaseUnskilledWorkers = () => {
        setUnskilledWorkers((previous) => Math.max(0, previous - 1));
    };
    const increaseSemiSkilledWorkers = () => {
        setSemiSkilledWorkers((previous) => previous + 1);
    };
    const decreaseSemiSkilledWorkers = () => {
        setSemiSkilledWorkers((previous) => Math.max(0, previous - 1));
    };

    const handleApprove = async () => {
    if (!selectedWorkOrder) {
        return;
    }

    try {
        setError("");

        const response = await fetch(
            `${API_BASE}/site-engineer/work-orders/${selectedWorkOrder.id}/approve`,
            {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    skilled_workers: skilledWorkers,
                    unskilled_workers: unskilledWorkers,
                    semi_skilled_workers: semiSkilledWorkers,
                    remark: remark.trim(),

                    materials: selectedMaterials
                        .filter(
                            (material) =>
                                Number(material.quantity) > 0
                        )
                        .map((material) => ({
                            material_id: material.id,
                            quantity: Number(material.quantity),
                        })),
                }),
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(
                data.detail ||
                "Failed to approve work order."
            );
        }

        alert(
    data.message ||
    "Work Order approved successfully."
);

await fetchWorkOrder(selectedWorkOrder.id);

    } catch (err) {
        console.error(err);

        setError(
            err.message ||
            "Failed to approve work order."
        );
    }
};

    const handleDownloadExcel = () => {
    if (!selectedWorkOrder) {
        return;
    }

    window.open(
        `${API_BASE}/work-records/${selectedWorkOrder.project_id}/download`,
        "_blank"
    );
};

    const handleReject = async () => {
        if (!selectedWorkOrder) {
            return;
        }

        if (!rejectionReason.trim()) {
            setError("Please enter a rejection reason.");
            return;
        }

        try {
            setError("");

            const response = await fetch(
                `${API_BASE}/site-engineer/work-orders/${selectedWorkOrder.id}/reject`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        reason: rejectionReason.trim(),
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.detail || "Failed to reject work order."
                );
            }

            alert(data.message || "Work Order rejected.");
            navigate("/engineer/work-orders");
        } catch (err) {
            console.error(err);
            setError(err.message || "Failed to reject work order.");
        }
    };

    const openMaterialConsumption = () => {
        if (!selectedWorkOrder) {
            return;
        }

        navigate(
            `/work-orders/${selectedWorkOrder.project_id}/${selectedWorkOrder.id}/material`
        );
    };

    const handleDeleteWorkOrder = async (id) => {
        const confirmed = window.confirm(
            `Delete Work Order #${id}?`
        );

        if (!confirmed) {
            return;
        }

        try {
            const response = await fetch(
                `${API_BASE}/generated-work-order/${id}`,
                {
                    method: "DELETE",
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.detail || "Failed to delete work order."
                );
            }

            alert(data.message || "Work order deleted successfully.");

            setWorkOrders((previous) =>
                previous.filter((item) => item.id !== id)
            );
        } catch (err) {
            console.error(err);
            alert(err.message || "Failed to delete work order.");
        }
    };

    if (loading) {
        return (
            <div
                style={{
                    minHeight: "100vh",
                    padding: "40px",
                    fontFamily: "Inter, sans-serif",
                    background: "#f8fafc",
                }}
            >
                Loading work orders...
            </div>
        );
    }

    if (error) {
        return (
            <div
                style={{
                    minHeight: "100vh",
                    padding: "40px",
                    fontFamily: "Inter, sans-serif",
                    background: "#f8fafc",
                    boxSizing: "border-box",
                }}
            >
                <div
                    style={{
                        maxWidth: "1400px",
                        margin: "0 auto",
                    }}
                >
                    <div
                        style={{
                            background: "#fee2e2",
                            color: "#991b1b",
                            padding: "15px",
                            borderRadius: "8px",
                        }}
                    >
                        {error}
                    </div>

                    <button
                        type="button"
                        onClick={() => navigate("/engineer/work-orders")}
                        style={{
                            marginTop: "20px",
                            padding: "10px 18px",
                            border: "1px solid #cbd5e1",
                            borderRadius: "6px",
                            background: "white",
                            cursor: "pointer",
                        }}
                    >
                        Back
                    </button>
                </div>
            </div>
        );
    }

    if (workOrderId && selectedWorkOrder) {
        return (
            <div
                style={{
                    minHeight: "100vh",
                    background: "#f8fafc",
                    padding: "40px",
                    fontFamily: "Inter, sans-serif",
                    boxSizing: "border-box",
                }}
            >
                <div
                    style={{
                        maxWidth: "1400px",
                        margin: "0 auto",
                    }}
                >
                 
                    <button
                        type="button"
                        onClick={() => navigate("/engineer/work-orders")}
                        style={{
                            padding: "10px 18px",
                            borderRadius: "6px",
                            border: "1px solid #cbd5e1",
                            background: "white",
                            cursor: "pointer",
                            fontSize: "15px",
                        }}
                    >
                        ← Back to Work Orders
                    </button>

                    <div
                        style={{
                            background: "white",
                            marginTop: "25px",
                            padding: "35px",
                            borderRadius: "10px",
                            border: "1px solid #e2e8f0",
                            boxSizing: "border-box",
                        }}
                    >
                    
                        <div
                            style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "flex-start",
                                gap: "20px",
                            }}
                        >
                            <div>
                                <h1
                                    style={{
                                        marginTop: 0,
                                        marginBottom: "8px",
                                    }}
                                >
                                    Work Order #{selectedWorkOrder.id}
                                </h1>

                                <p
                                    style={{
                                        color: "#64748b",
                                        margin: 0,
                                    }}
                                >
                                    Project: {selectedWorkOrder.project_id}
                                </p>
                            </div>

                            <span
                                style={{
                                    padding: "8px 15px",
                                    background: selectedWorkOrder.status === "Approved" ? "#dcfce7" : "#fef3c7",
                                    color: selectedWorkOrder.status === "Approved" ? "#166534" : "#92400e",
                                    borderRadius: "20px",
                                    fontWeight: 600,
                                }}
                            >
                                {selectedWorkOrder.status || "Pending Approval"}
                            </span>
                        </div>

                        <hr
                            style={{
                                margin: "25px 0",
                                border: 0,
                                borderTop: "1px solid #e2e8f0",
                            }}
                        />

                        <h2>Work Order Details</h2>

                        <div
                            style={{
                                display: "grid",
                                gridTemplateColumns:
                                    "repeat(3, minmax(0, 1fr))",
                                gap: "25px",
                                marginTop: "20px",
                            }}
                        >
                            <div>
                                <strong>Contractor</strong>
                                <p>
                                    {selectedWorkOrder.contractor_name || "-"}
                                </p>
                            </div>

                            <div>
                                <strong>Start Date</strong>
                                <p>
                                    {selectedWorkOrder.start_date
                                        ? new Date(
                                              selectedWorkOrder.start_date
                                          ).toLocaleDateString("en-GB")
                                        : "-"}
                                </p>
                            </div>

                            <div>
                                <strong>End Date</strong>
                                <p>
                                    {selectedWorkOrder.end_date
                                        ? new Date(
                                              selectedWorkOrder.end_date
                                          ).toLocaleDateString("en-GB")
                                        : "-"}
                                </p>
                            </div>

                        </div>

                        {selectedWorkOrder.status !== "Approved" && (<>
                      
                        <div
                            style={{
                                marginTop: "35px",
                                background: "#fff",
                                border: "1px solid #e2e8f0",
                                borderRadius: "12px",
                                padding: "25px",
                                overflowX: "auto",
                                boxSizing: "border-box",
                            }}
                        >
                            <h2
                                style={{
                                    margin: "0 0 20px 0",
                                }}
                            >
                                BOQ Items
                            </h2>

                            <table
                                style={{
                                    width: "100%",
                                    minWidth: "850px",
                                    borderCollapse: "collapse",
                                    border: "1px solid #cbd5e1",
                                    tableLayout: "fixed",
                                }}
                            >
                                <thead>
                                    <tr>
                                        <th
                                            style={{
                                                ...thStyle,
                                                width: "8%",
                                                textAlign: "center",
                                            }}
                                        >
                                            Sl.No.
                                        </th>
                                        <th
                                            style={{
                                                ...thStyle,
                                                width: "40%",
                                            }}
                                        >
                                            Description
                                        </th>
                                        <th
                                            style={{
                                                ...thStyle,
                                                width: "8%",
                                                textAlign: "center",
                                            }}
                                        >
                                            Unit
                                        </th>
                                        <th
                                            style={{
                                                ...thStyle,
                                                width: "12%",
                                                textAlign: "center",
                                            }}
                                        >
                                            Quantity
                                        </th>
                                        
                                        <th style={{ ...thStyle, width: "16%", textAlign: "center", whiteSpace: "normal", lineHeight: 1.4, overflowWrap: "anywhere" }}>
                                            Negotiated Rate
                                        </th>
                                        <th style={{ ...thStyle, width: "16%", textAlign: "center", whiteSpace: "normal", lineHeight: 1.4 }}>
                                            Approved Rate
                                        </th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {selectedWorkOrder.items?.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={6}
                                                style={{
                                                    ...tdStyle,
                                                    textAlign: "center",
                                                }}
                                            >
                                                No BOQ items found.
                                            </td>
                                        </tr>
                                    ) : (
                                        selectedWorkOrder.items.map(
                                            (item, index) => (
                                                <tr
                                                    key={
                                                        item.id ||
                                                        item.sl_no ||
                                                        index
                                                    }
                                                >
                                                    <td
                                                        style={{
                                                            ...tdStyle,
                                                            textAlign: "center",
                                                        }}
                                                    >
                                                        {item.sl_no ||
                                                            index + 1}
                                                    </td>

                                                    <td
                                                        style={{
                                                            ...tdStyle,
                                                            whiteSpace: "normal",
                                                            wordBreak: "break-word",
                                                        }}
                                                    >
                                                        {item.description || "-"}
                                                    </td>

                                                    <td
                                                        style={{
                                                            ...tdStyle,
                                                            textAlign: "center",
                                                        }}
                                                    >
                                                        {item.unit || "-"}
                                                    </td>

                                                    <td
                                                        style={{
                                                            ...tdStyle,
                                                            textAlign: "center",
                                                        }}
                                                    >
                                                        {Number(
                                                            item.quantity || 0
                                                        ).toLocaleString(
                                                            "en-IN",
                                                            {
                                                                maximumFractionDigits: 2,
                                                            }
                                                        )}
                                                    </td>

                                                    <td style={{ ...tdStyle, textAlign: "right" }}>
                                                        ₹{Number(item.negotiable_rate ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                                                    </td>
                                                    <td style={{ ...tdStyle, textAlign: "right" }}>
                                                        ₹{Number(item.approved_rate ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                                                    </td>
                                                </tr>
                                            )
                                        )
                                    )}
                                </tbody>
                            </table>
                        </div>
                        </>)}
                        {selectedWorkOrder.status === "Approved" && (<>
                      
                        <div
                            style={{
                                marginTop: "20px",
                                display: "flex",
                                justifyContent: "flex-start",
                            }}
                        >
                            <button
                                type="button"
                                onClick={openMaterialConsumption}
                                style={{
                                    padding: "13px 24px",
                                    background: "#f59e0b",
                                    color: "#ffffff",
                                    border: "none",
                                    borderRadius: "8px",
                                    cursor: "pointer",
                                    fontSize: "16px",
                                    fontWeight: 600,
                                }}
                            >
                                📦 Material Consumption →
                            </button>
                        </div>
                        </>)}

                        {selectedWorkOrder?.status === "Approved" && (
<div
    style={{
        marginTop: "30px",
        padding: "20px",
        border: "1px solid #ddd",
        borderRadius: "10px",
        background: "#fff",
    }}
>
    <h2
        style={{
            marginTop: 0,
            marginBottom: "8px",
        }}
    >
        Area Covered
    </h2>

    <p
        style={{
            marginTop: 0,
            marginBottom: "20px",
            color: "#64748b",
        }}
    >
        Enter the area completed on a daily basis for each BOQ item.
    </p>

    <div
        style={{
            marginBottom: "25px",
            maxWidth: "300px",
        }}
    >
        <label
            style={{
                display: "block",
                fontWeight: 600,
                marginBottom: "8px",
            }}
        >
            Date
        </label>

        <input
            type="date"
            value={areaDate}
            onChange={(event) =>
                setAreaDate(event.target.value)
            }
            style={{
                width: "100%",
                padding: "11px",
                border: "1px solid #cbd5e1",
                borderRadius: "6px",
                fontSize: "15px",
                boxSizing: "border-box",
            }}
        />
    </div>

    {areaProgressLoading ? (
        <p>Loading area progress...</p>
    ) : (
        selectedWorkOrder.items.map((item, index) => {
            const totalArea = Number(item.quantity || 0);

            const totalCovered = getTotalAreaCovered(
                item.id
            );

            const remainingArea = Math.max(
                0,
                totalArea - totalCovered
            );

            const itemHistory =
                getAreaProgressForItem(item.id);

            return (
                <div
                    key={item.id || index}
                    style={{
                        border: "1px solid #e2e8f0",
                        borderRadius: "10px",
                        padding: "20px",
                        marginBottom: "20px",
                        background: "#f8fafc",
                    }}
                >
                    
                    <div
                        style={{
                            display: "grid",
                            gridTemplateColumns:
                                "1fr 2fr 1fr 1fr 1fr",
                            gap: "15px",
                            marginBottom: "20px",
                        }}
                    >
                        <div>
                            <strong>BOQ No.</strong>
                            <p style={{ margin: "6px 0 0" }}>
                                {item.sl_no || "-"}
                            </p>
                        </div>

                        <div>
                            <strong>Type of Work</strong>
                            <p style={{ margin: "6px 0 0" }}>
                                {item.description || "-"}
                            </p>
                        </div>

                        <div>
                            <strong>Unit</strong>
                            <p style={{ margin: "6px 0 0" }}>
                                {item.unit || "-"}
                            </p>
                        </div>

                        <div>
                            <strong>Total Area</strong>
                            <p
                                style={{
                                    margin: "6px 0 0",
                                    fontWeight: 600,
                                }}
                            >
                                {totalArea.toLocaleString(
                                    "en-IN",
                                    {
                                        maximumFractionDigits: 2,
                                    }
                                )}{" "}
                                {item.unit || ""}
                            </p>
                        </div>

                        <div>
                            <strong>Remaining</strong>
                            <p
                                style={{
                                    margin: "6px 0 0",
                                    fontWeight: 600,
                                }}
                            >
                                {remainingArea.toLocaleString(
                                    "en-IN",
                                    {
                                        maximumFractionDigits: 2,
                                    }
                                )}{" "}
                                {item.unit || ""}
                            </p>
                        </div>
                    </div>

                    <div
                        style={{
                            display: "grid",
                            gridTemplateColumns:
                                "1fr 2fr auto",
                            gap: "15px",
                            alignItems: "end",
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
                                Area Covered Today
                            </label>

                            <input
                                type="number"
                                min="0"
                                max={remainingArea}
                                step="0.01"
                                value={
                                    areaValue[item.id] ?? ""
                                }
                                onChange={(event) =>
                                    handleAreaValueChange(
                                        item.id,
                                        event.target.value
                                    )
                                }
                                disabled={
                                    remainingArea <= 0
                                }
                                placeholder="Enter area"
                                style={{
                                    width: "100%",
                                    padding: "11px",
                                    border: "1px solid #cbd5e1",
                                    borderRadius: "6px",
                                    fontSize: "15px",
                                    boxSizing: "border-box",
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
                                Remark
                            </label>

                            <input
                                type="text"
                                value={
                                    areaRemark[item.id] ?? ""
                                }
                                onChange={(event) =>
                                    handleAreaRemarkChange(
                                        item.id,
                                        event.target.value
                                    )
                                }
                                placeholder="Optional remark"
                                style={{
                                    width: "100%",
                                    padding: "11px",
                                    border: "1px solid #cbd5e1",
                                    borderRadius: "6px",
                                    fontSize: "15px",
                                    boxSizing: "border-box",
                                }}
                            />
                        </div>

                        <button
                            type="button"
                            onClick={() =>
                                saveAreaProgress(item)
                            }
                            disabled={remainingArea <= 0}
                            style={{
                                padding: "11px 20px",
                                background:
                                    remainingArea <= 0
                                        ? "#94a3b8"
                                        : "#2563eb",
                                color: "white",
                                border: "none",
                                borderRadius: "6px",
                                cursor:
                                    remainingArea <= 0
                                        ? "not-allowed"
                                        : "pointer",
                                fontWeight: 600,
                                whiteSpace: "nowrap",
                            }}
                        >
                            {remainingArea <= 0
                                ? "Completed"
                                : "Add Entry"}
                        </button>
                    </div>

                    <div
                        style={{
                            display: "flex",
                            gap: "30px",
                            marginTop: "20px",
                            padding: "15px",
                            background: "#ffffff",
                            borderRadius: "8px",
                            border: "1px solid #e2e8f0",
                        }}
                    >
                        <div>
                            <strong>Total Area:</strong>{" "}
                            {totalArea.toLocaleString(
                                "en-IN",
                                {
                                    maximumFractionDigits: 2,
                                }
                            )}{" "}
                            {item.unit || ""}
                        </div>

                        <div>
                            <strong>Total Covered:</strong>{" "}
                            {totalCovered.toLocaleString(
                                "en-IN",
                                {
                                    maximumFractionDigits: 2,
                                }
                            )}{" "}
                            {item.unit || ""}
                        </div>

                        <div>
                            <strong>Remaining:</strong>{" "}
                            {remainingArea.toLocaleString(
                                "en-IN",
                                {
                                    maximumFractionDigits: 2,
                                }
                            )}{" "}
                            {item.unit || ""}
                        </div>
                    </div>
                    
                    {itemHistory.length > 0 && (
                        <div
                            style={{
                                marginTop: "20px",
                            }}
                        >
                            <h3
                                style={{
                                    marginBottom: "12px",
                                }}
                            >
                                Daily History
                            </h3>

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
                                        background:
                                            "#ffffff",
                                    }}
                                >
                                    <thead>
                                        <tr>
                                            <th
                                                style={
                                                    thStyle
                                                }
                                            >
                                                Date
                                            </th>

                                            <th
                                                style={{
                                                    ...thStyle,
                                                    textAlign: "center",
                                                }}
                                            >
                                                Time
                                            </th>

                                            <th
                                                style={{
                                                    ...thStyle,
                                                    textAlign: "center",
                                                }}
                                            >
                                                Area Covered
                                            </th>

                                            <th
                                                style={thStyle}
                                            >
                                                Remark
                                            </th>

                                            <th
                                                style={{
                                                    ...thStyle,
                                                    width: "100px",
                                                    textAlign:
                                                        "center",
                                                }}
                                            >
                                                Action
                                            </th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {itemHistory.map(
                                            (entry) => (
                                                <tr
                                                    key={
                                                        entry.id
                                                    }
                                                >
                                                    <td
                                                        style={
                                                            tdStyle
                                                        }
                                                    >
                                                        {
                                                            entry.entry_date
                                                        }
                                                    </td>

                                                    <td
                                                        style={{
                                                            ...tdStyle,
                                                            textAlign: "center",
                                                            whiteSpace: "nowrap",
                                                        }}
                                                    >
                                                        {formatEntryTime(entry.created_at)}
                                                    </td>

                                                    <td
                                                        style={{
                                                            ...tdStyle,
                                                            textAlign:
                                                                "center",
                                                        }}
                                                    >
                                                        {Number(
                                                            entry.area_covered ||
                                                                0
                                                        ).toLocaleString(
                                                            "en-IN",
                                                            {
                                                                maximumFractionDigits: 2,
                                                            }
                                                        )}{" "}
                                                        {item.unit ||
                                                            ""}
                                                    </td>

                                                    <td
                                                        style={
                                                            tdStyle
                                                        }
                                                    >
                                                        {
                                                            entry.remarks ||
                                                                "-"
                                                        }
                                                    </td>

                                                    <td
                                                        style={{
                                                            ...tdStyle,
                                                            textAlign:
                                                                "center",
                                                        }}
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                deleteAreaProgress(
                                                                    entry.id
                                                                )
                                                            }
                                                            style={{
                                                                padding:
                                                                    "7px 12px",
                                                                background:
                                                                    "#dc2626",
                                                                color: "white",
                                                                border: "none",
                                                                borderRadius:
                                                                    "5px",
                                                                cursor: "pointer",
                                                            }}
                                                        >
                                                            Delete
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
            );
        })
    )}
</div>
                        )}

                        {selectedWorkOrder.status !== "Approved" && (<>
                   
                        <div
                            style={{
                                marginTop: "30px",
                                padding: "20px",
                                border: "1px solid #ddd",
                                borderRadius: "10px",
                                background: "#fff",
                            }}
                        >
                            <h2
                                style={{
                                    marginTop: 0,
                                    marginBottom: "20px",
                                }}
                            >
                                Materials Required
                            </h2>

                            <select
                                defaultValue=""
                                onChange={addMaterial}
                                disabled={materialsLoading}
                                style={{
                                    width: "100%",
                                    padding: "12px",
                                    fontSize: "16px",
                                    border: "1px solid #cbd5e1",
                                    borderRadius: "6px",
                                    marginBottom: "20px",
                                    boxSizing: "border-box",
                                }}
                            >
                                <option value="">
                                    {materialsLoading
                                        ? "Loading materials..."
                                        : "Select Material"}
                                </option>

                                {materials
                                    .filter(
                                        (material) =>
                                            !selectedMaterials.some(
                                                (selected) =>
                                                    Number(selected.id) ===
                                                    Number(material.id)
                                            )
                                    )
                                    .map((material) => (
                                        <option
                                            key={material.id}
                                            value={material.id}
                                        >
                                            {material.name}
                                        </option>
                                    ))}
                            </select>

                            {selectedMaterials.length > 0 && (
                                <table
                                    style={{
                                        width: "100%",
                                        borderCollapse: "collapse",
                                    }}
                                >
                                    <thead>
                                        <tr>
                                            <th style={thStyle}>Material</th>
                                            <th style={thStyle}>Quantity</th>
                                            <th style={thStyle}>Unit</th>
                                            <th style={thStyle}>Action</th>
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {selectedMaterials.map((material) => (
                                            <tr key={material.id}>
                                                <td style={tdStyle}>
                                                    {material.name}
                                                </td>

                                                <td style={tdStyle}>
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="any"
                                                        value={
                                                            material.quantity ===
                                                            0
                                                                ? ""
                                                                : material.quantity
                                                        }
                                                        placeholder="0"
                                                        onChange={(event) =>
                                                            updateMaterialQuantity(
                                                                material.id,
                                                                event.target.value
                                                            )
                                                        }
                                                        style={{
                                                            width: "100px",
                                                            padding: "8px",
                                                            fontSize: "15px",
                                                            boxSizing:
                                                                "border-box",
                                                        }}
                                                    />
                                                </td>

                                                <td style={tdStyle}>
                                                    {material.unit}
                                                </td>

                                                <td
                                                    style={{
                                                        ...tdStyle,
                                                        textAlign: "center",
                                                        whiteSpace: "nowrap",
                                                    }}
                                                >
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            increaseMaterialQuantity(
                                                                material.id
                                                            )
                                                        }
                                                        style={{
                                                            ...actionButtonStyle,
                                                            background: "#16a34a",
                                                            marginRight: "8px",
                                                        }}
                                                    >
                                                        +
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            decreaseMaterialQuantity(
                                                                material.id
                                                            )
                                                        }
                                                        style={{
                                                            ...actionButtonStyle,
                                                            background: "#dc2626",
                                                        }}
                                                    >
                                                        −
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>

                        </>)}

                        {selectedWorkOrder.status !== "Approved" && (<>
                 
                        <div
                            style={{
                                marginTop: "35px",
                                background: "#fff",
                                border: "1px solid #e2e8f0",
                                borderRadius: "12px",
                                padding: "25px",
                                boxSizing: "border-box",
                            }}
                        >
                            <h2
                                style={{
                                    margin: "0 0 20px 0",
                                }}
                            >
                                Workers
                            </h2>

                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    padding: "15px 20px",
                                    border: "1px solid #ddd",
                                    borderRadius: "8px",
                                    marginBottom: "15px",
                                }}
                            >
                                <span
                                    style={{
                                        fontSize: "18px",
                                        fontWeight: 600,
                                    }}
                                >
                                    Skilled Workers
                                </span>

                                <div
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "10px",
                                    }}
                                >
                                    <span
                                        style={{
                                            minWidth: "50px",
                                            textAlign: "center",
                                            fontSize: "20px",
                                            fontWeight: 600,
                                        }}
                                    >
                                        {skilledWorkers}
                                    </span>

                                    <button
                                        type="button"
                                        onClick={increaseSkilledWorkers}
                                        style={{
                                            ...actionButtonStyle,
                                            background: "#16a34a",
                                        }}
                                    >
                                        +
                                    </button>

                                    <button
                                        type="button"
                                        onClick={decreaseSkilledWorkers}
                                        style={{
                                            ...actionButtonStyle,
                                            background: "#dc2626",
                                        }}
                                    >
                                        −
                                    </button>
                                </div>
                            </div>

                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    marginBottom: "20px",
                                    padding: "15px 20px",
                                    border: "1px solid #ddd",
                                    borderRadius: "8px",
                                }}
                            >
                                <span
                                    style={{
                                        fontSize: "18px",
                                        fontWeight: 600,
                                    }}
                                >
                                    Unskilled Workers
                                </span>

                                <div
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "10px",
                                    }}
                                >
                                    <span
                                        style={{
                                            minWidth: "50px",
                                            textAlign: "center",
                                            fontSize: "20px",
                                            fontWeight: 600,
                                        }}
                                    >
                                        {unskilledWorkers}
                                    </span>

                                    <button
                                        type="button"
                                        onClick={increaseUnskilledWorkers}
                                        style={{
                                            ...actionButtonStyle,
                                            background: "#16a34a",
                                        }}
                                    >
                                        +
                                    </button>

                                    <button
                                        type="button"
                                        onClick={decreaseUnskilledWorkers}
                                        style={{
                                            ...actionButtonStyle,
                                            background: "#dc2626",
                                        }}
                                    >
                                        −
                                    </button>
                                </div>
                            </div>

                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    padding: "15px 20px",
                                    border: "1px solid #ddd",
                                    borderRadius: "8px",
                                    marginBottom: "15px",
                                }}
                            >
                                <span
                                    style={{
                                        fontSize: "18px",
                                        fontWeight: 600,
                                    }}
                                >
                                    Semi Skilled Workers
                                </span>

                                <div
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "10px",
                                    }}
                                >
                                    <span
                                        style={{
                                            minWidth: "50px",
                                            textAlign: "center",
                                            fontSize: "20px",
                                            fontWeight: 600,
                                        }}
                                    >
                                        {semiSkilledWorkers}
                                    </span>

                                    <button
                                        type="button"
                                        onClick={increaseSemiSkilledWorkers}
                                        style={{
                                            ...actionButtonStyle,
                                            background: "#16a34a",
                                        }}
                                    >
                                        +
                                    </button>

                                    <button
                                        type="button"
                                        onClick={decreaseSemiSkilledWorkers}
                                        style={{
                                            ...actionButtonStyle,
                                            background: "#dc2626",
                                        }}
                                    >
                                        −
                                    </button>
                                </div>
                            </div>
                              </div>

                        </>)}

                        {selectedWorkOrder.status !== "Approved" && (<>
                     
                        <div
                            style={{
                                marginTop: "40px",
                                borderTop: "1px solid #e2e8f0",
                                paddingTop: "25px",
                            }}
                        >
                            {rejecting && (
                                <div style={{ marginBottom: "20px" }}>
                                    <label
                                        style={{
                                            fontWeight: 600,
                                        }}
                                    >
                                        Rejection Reason
                                    </label>

                                    <textarea
                                        value={rejectionReason}
                                        onChange={(event) =>
                                            setRejectionReason(
                                                event.target.value
                                            )
                                        }
                                        rows={4}
                                        style={{
                                            display: "block",
                                            width: "100%",
                                            marginTop: "8px",
                                            padding: "10px",
                                            boxSizing: "border-box",
                                            border: "1px solid #cbd5e1",
                                            borderRadius: "6px",
                                        }}
                                        placeholder="Enter the reason for rejecting this work order"
                                    />
                                </div>
                            )}

                            {!rejecting ? (
                                <div
                                    style={{
                                        display: "flex",
                                        gap: "15px",
                                    }}
                                >
                                    <button
                                        type="button"
                                        onClick={handleApprove}
                                        style={{
    padding: "14px 30px",
    background: "#16a34a",
    color: "white",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: "16px",
    height: "64px",
}}
                                    >
                                        Approve Work Order
                                    </button>

<div>
    <button
        type="button"
        onClick={() => setShowRemark(!showRemark)}
        style={{
    padding: "14px 30px",
    background: "#16a34a",
    color: "white",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
    fontWeight: 600,
    fontSize: "16px",
    height: "64px",
}}
    >
        {showRemark ? "Hide Remark" : "Add Remark"}
    </button>

    {showRemark && (
        <div
            style={{
                marginTop: "15px",
            }}
        >
            <textarea
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="Enter remark..."
                rows={5}
                style={{
                    width: "100%",
                    padding: "12px",
                    fontSize: "16px",
                    border: "1px solid #cbd5e1",
                    borderRadius: "6px",
                    resize: "vertical",
                    boxSizing: "border-box",
                }}
            />
        </div>
    )}
</div>

                                </div>
                            ) : (
                                <div
                                    style={{
                                        display: "flex",
                                        gap: "15px",
                                    }}
                                >
                                    <button
                                        type="button"
                                        onClick={handleReject}
                                        style={{
                                            padding: "12px 25px",
                                            background: "#dc2626",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "6px",
                                            cursor: "pointer",
                                            fontWeight: 600,
                                        }}
                                    >
                                        Confirm Rejection
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => {
                                            setRejecting(false);
                                            setRejectionReason("");
                                            setError("");
                                        }}
                                        style={{
                                            padding: "12px 25px",
                                            background: "#e2e8f0",
                                            color: "#334155",
                                            border: "none",
                                            borderRadius: "6px",
                                            cursor: "pointer",
                                        }}
                                    >
                                        Cancel
                                    </button>
                                </div>
                            )}
                        </div>
                        </>)}
                    </div>
                </div>
            </div>
        );
    }

return (
    <div
        style={{
            padding: "40px",
            fontFamily: "Inter, sans-serif",
            background: "#f8fafc",
            minHeight: "100vh",
            boxSizing: "border-box",
        }}
    >
        <div
            style={{
                maxWidth: "1400px",
                margin: "0 auto",
            }}
        >

            <button
                type="button"
                onClick={() => navigate("/engineer")}
                style={{
                    padding: "10px 18px",
                    borderRadius: "6px",
                    border: "1px solid #cbd5e1",
                    background: "white",
                    cursor: "pointer",
                }}
            >
                ← Dashboard
            </button>

            <h1
                style={{
                    marginTop: "50px",
                    marginBottom: "20px",
                }}
            >
                Pending Work Orders
            </h1>

            <p
                style={{
                    color: "#64748b",
                    marginBottom: "45px",
                }}
            >
                Work orders generated by office staff and waiting for
                your approval.
            </p>

            {loading ? (
                <div
                    style={{
                        background: "white",
                        padding: "30px",
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                    }}
                >
                    Loading work orders...
                </div>
            ) : workOrders.length === 0 ? (

                <div
                    style={{
                        background: "white",
                        padding: "30px",
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                        color: "#64748b",
                    }}
                >
                    No work orders are pending approval.
                </div>

            ) : (

                <div
                    style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "15px",
                    }}
                >

                    {workOrders.map((workOrder) => (

                        <div
                            key={workOrder.id}
                            style={{
                                background: "white",
                                padding: "25px",
                                borderRadius: "10px",
                                border: "1px solid #e2e8f0",
                            }}
                        >

                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                }}
                            >

                                <div>

                                    <h2 style={{ margin: 0 }}>
                                        Work Order #{workOrder.id}
                                    </h2>

                                    <p
                                        style={{
                                            color: "#64748b",
                                        }}
                                    >
                                        Project: {workOrder.project_id}
                                    </p>

                                </div>

                                <span
                                    style={{
                                        padding: "6px 12px",
                                        background: "#fef3c7",
                                        color: "#92400e",
                                        borderRadius: "20px",
                                        fontWeight: 600,
                                    }}
                                >
                                    {workOrder.status}
                                </span>

                            </div>

                            <div
                                style={{
                                    display: "grid",
                                    gridTemplateColumns:
                                        "repeat(4, minmax(0, 1fr))",
                                    gap: "20px",
                                    marginTop: "20px",
                                }}
                            >

                                <div>
                                    <strong>Contractor</strong>
                                    <p>
                                        {workOrder.contractor_name || "-"}
                                    </p>
                                </div>

                                <div>
                                    <strong>Start Date</strong>
                                    <p>
                                        {workOrder.start_date || "-"}
                                    </p>
                                </div>

                                <div>
                                    <strong>End Date</strong>
                                    <p>
                                        {workOrder.end_date || "-"}
                                    </p>
                                </div>

                                <div>
                                    <strong>Rate</strong>
                                    <p>
                                        ₹
                                        {Number(
                                            workOrder.rate || 0
                                        ).toLocaleString("en-IN")}
                                    </p>
                                </div>

                            </div>

                            <div style={{ marginTop: "15px" }}>

                                <button
                                    type="button"
                                    onClick={() =>
                                        navigate(
                                            `/engineer/work-orders/${workOrder.id}`
                                        )
                                    }
                                    style={{
                                        padding: "10px 20px",
                                        border: "none",
                                        borderRadius: "6px",
                                        background: "#2563eb",
                                        color: "white",
                                        cursor: "pointer",
                                    }}
                                >
                                    Review & Approve
                                </button>

                            </div>

                        </div>

                    ))}

                </div>

            )}

            <h1
                style={{
                    marginTop: "80px",
                    marginBottom: "20px",
                }}
            >
                Approved Work Orders
            </h1>

            <p
                style={{
                    color: "#64748b",
                    marginBottom: "45px",
                }}
            >
                Approved work orders available for daily progress entry.
            </p>

            {approvedWorkOrders.length === 0 ? (

                <div
                    style={{
                        background: "white",
                        padding: "30px",
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                        color: "#64748b",
                    }}
                >
                    No approved work orders.
                </div>

            ) : (

                <div
                    style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "15px",
                    }}
                >

                    {approvedWorkOrders.map((workOrder) => (

                        <div
                            key={workOrder.id}
                            style={{
                                background: "white",
                                padding: "25px",
                                borderRadius: "10px",
                                border: "1px solid #e2e8f0",
                            }}
                        >

                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                }}
                            >

                                <div>

                                    <h2 style={{ margin: 0 }}>
                                        Work Order #{workOrder.id}
                                    </h2>

                                    <p
                                        style={{
                                            color: "#64748b",
                                        }}
                                    >
                                        Project: {workOrder.project_id}
                                    </p>

                                </div>

                                <span
                                    style={{
                                        padding: "6px 12px",
                                        background: "#dcfce7",
                                        color: "#166534",
                                        borderRadius: "20px",
                                        fontWeight: 600,
                                    }}
                                >
                                    Approved
                                </span>

                            </div>

                            <div
                                style={{
                                    display: "grid",
                                    gridTemplateColumns:
                                        "repeat(4, minmax(0, 1fr))",
                                    gap: "20px",
                                    marginTop: "20px",
                                }}
                            >

                                <div>
                                    <strong>Contractor</strong>
                                    <p>
                                        {workOrder.contractor_name || "-"}
                                    </p>
                                </div>

                                <div>
                                    <strong>Start Date</strong>
                                    <p>
                                        {workOrder.start_date || "-"}
                                    </p>
                                </div>

                                <div>
                                    <strong>End Date</strong>
                                    <p>
                                        {workOrder.end_date || "-"}
                                    </p>
                                </div>

                                <div>
                                    <strong>Rate</strong>
                                    <p>
                                        ₹
                                        {Number(
                                            workOrder.rate || 0
                                        ).toLocaleString("en-IN")}
                                    </p>
                                </div>

                            </div>

                            <div
                                style={{
                                    marginTop: "20px",
                                    display: "flex",
                                    gap: "10px",
                                }}
                            >

                                <button
                                    type="button"
                                    onClick={() =>
                                        navigate(
                                            `/engineer/work-orders/${workOrder.id}`
                                        )
                                    }
                                    style={{
                                        padding: "10px 20px",
                                        border: "none",
                                        borderRadius: "6px",
                                        background: "#16a34a",
                                        color: "white",
                                        cursor: "pointer",
                                    }}
                                >
                                    Open Work Order
                                </button>

                            </div>

                        </div>

                    ))}

                </div>

            )}

        </div>
    </div>
);
}
