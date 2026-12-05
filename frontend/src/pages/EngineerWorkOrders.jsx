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

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [rejecting, setRejecting] = useState(false);
    const [rejectionReason, setRejectionReason] = useState("");

    const [materials, setMaterials] = useState([]);
    const [selectedMaterials, setSelectedMaterials] = useState([]);
    const [materialsLoading, setMaterialsLoading] = useState(true);

    const [skilledWorkers, setSkilledWorkers] = useState(0);
    const [unskilledWorkers, setUnskilledWorkers] = useState(0);

    /* =====================================================
       LOAD WORK ORDERS
    ===================================================== */

    useEffect(() => {
        if (workOrderId) {
            fetchWorkOrder(workOrderId);
        } else {
            fetchPendingWorkOrders();
        }
    }, [workOrderId]);

    /* =====================================================
       LOAD PENDING WORK ORDERS
    ===================================================== */

    const fetchPendingWorkOrders = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await fetch(
                `${API_BASE}/site-engineer/pending-work-orders`
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.detail || "Failed to load pending work orders."
                );
            }

            setWorkOrders(data);
        } catch (err) {
            console.error(err);
            setError(err.message || "Failed to load work orders.");
        } finally {
            setLoading(false);
        }
    };

    /* =====================================================
       LOAD SINGLE WORK ORDER
    ===================================================== */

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

            /* Load existing allocated materials into the editable list. */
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

            /* Use these if the backend already returns worker counts. */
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
        } catch (err) {
            console.error(err);
            setError(err.message || "Failed to load work order.");
        } finally {
            setLoading(false);
        }
    };

    /* =====================================================
       LOAD MATERIAL MASTER LIST
    ===================================================== */

    useEffect(() => {
        const loadMaterials = async () => {
            try {
                setMaterialsLoading(true);

                const response = await fetch(`${API_BASE}/materials`);
                const data = await response.json();

                if (!response.ok) {
                    throw new Error(
                        data.detail || "Failed to load materials."
                    );
                }

                setMaterials(data);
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

    /* =====================================================
       MATERIAL MANAGEMENT
    ===================================================== */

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

    const removeMaterial = (id) => {
        setSelectedMaterials((previous) =>
            previous.filter((material) => Number(material.id) !== Number(id))
        );
    };

    /* =====================================================
       WORKER MANAGEMENT
    ===================================================== */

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

    /* =====================================================
       SAVE ENGINEER MATERIAL ALLOCATION
       Allocations are independent of BOQ and inventory stock.
    ===================================================== */

    const saveMaterialAllocations = async () => {
        if (!selectedWorkOrder) {
            throw new Error("Open a work order before allocating materials.");
        }

        const payload = {
            materials: selectedMaterials
                .filter((material) => Number(material.quantity) > 0)
                .map((material) => ({
                    material_id: Number(material.id),
                    quantity: Number(material.quantity),
                })),
        };

        const response = await fetch(
            `${API_BASE}/site-engineer/work-orders/${selectedWorkOrder.id}/materials`,
            {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            }
        );
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.detail || "Could not save material allocations.");
        }
        return data;
    };

    const handleSaveMaterialAllocations = async () => {
        try {
            setError("");
            const result = await saveMaterialAllocations();
            alert(result.message || "Material allocations saved.");
            if (selectedWorkOrder) {
                await fetchWorkOrder(selectedWorkOrder.id);
            }
        } catch (err) {
            setError(err.message || "Could not save material allocations.");
        }
    };

    /* =====================================================
       APPROVE WORK ORDER
    ===================================================== */

    const handleApprove = async () => {
        if (!selectedWorkOrder) {
            return;
        }

        try {
            setError("");

            // Persist the engineer's current allocation before approving.
            await saveMaterialAllocations();

            const response = await fetch(
                `${API_BASE}/site-engineer/work-orders/${selectedWorkOrder.id}/approve`,
                {
                    method: "PUT",
                }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.detail || "Failed to approve work order."
                );
            }

            alert(data.message || "Work Order approved successfully.");
            navigate("/engineer/work-orders");
        } catch (err) {
            console.error(err);
            setError(err.message || "Failed to approve work order.");
        }
    };

    /* =====================================================
       REJECT WORK ORDER
    ===================================================== */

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

    /* =====================================================
       MATERIAL CONSUMPTION
    ===================================================== */

    const openMaterialConsumption = () => {
        if (!selectedWorkOrder) {
            return;
        }

        navigate(
            `/work-orders/${selectedWorkOrder.project_id}/${selectedWorkOrder.id}/material`
        );
    };

    /* =====================================================
       DELETE WORK ORDER
    ===================================================== */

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

    /* =====================================================
       LOADING
    ===================================================== */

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

    /* =====================================================
       ERROR
    ===================================================== */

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

    /* =====================================================
       SINGLE WORK ORDER VIEW
    ===================================================== */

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
                    {/* BACK BUTTON */}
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

                    {/* MAIN CARD */}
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
                        {/* HEADER */}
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
                                    background: "#fef3c7",
                                    color: "#92400e",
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

                        {/* WORK ORDER DETAILS */}
                        <h2>Work Order Details</h2>

                        <div
                            style={{
                                display: "grid",
                                gridTemplateColumns:
                                    "repeat(4, minmax(0, 1fr))",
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

                            <div>
                                <strong>Negotiated Rate</strong>
                                <p>
                                    ₹
                                    {Number(
                                        selectedWorkOrder.rate || 0
                                    ).toLocaleString("en-IN")}
                                </p>
                            </div>
                        </div>

                        {/* BOQ ITEMS */}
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
                                                width: "52%",
                                            }}
                                        >
                                            Description
                                        </th>
                                        <th
                                            style={{
                                                ...thStyle,
                                                width: "10%",
                                                textAlign: "center",
                                            }}
                                        >
                                            Unit
                                        </th>
                                        <th
                                            style={{
                                                ...thStyle,
                                                width: "15%",
                                                textAlign: "center",
                                            }}
                                        >
                                            Quantity
                                        </th>
                                        <th
                                            style={{
                                                ...thStyle,
                                                width: "15%",
                                                textAlign: "center",
                                            }}
                                        >
                                            BOQ Rate
                                        </th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {selectedWorkOrder.items?.length === 0 ? (
                                        <tr>
                                            <td
                                                colSpan={5}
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

                                                    <td
                                                        style={{
                                                            ...tdStyle,
                                                            textAlign: "center",
                                                        }}
                                                    >
                                                        ₹
                                                        {Number(
                                                            item.boq_rate || 0
                                                        ).toLocaleString(
                                                            "en-IN",
                                                            {
                                                                maximumFractionDigits: 2,
                                                            }
                                                        )}
                                                    </td>
                                                </tr>
                                            )
                                        )
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* MATERIALS REQUIRED */}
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
                                    marginBottom: "12px",
                                }}
                            >
                                Manual Material Allocation
                            </h2>
                            <p style={{ color: "#475569", marginTop: 0, marginBottom: "18px" }}>
                                Assign materials and quantities here, independently of the BOQ. Allocation is not limited by inventory stock, and allocating materials does not reduce the inventory quantity.
                            </p>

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
                                                    <button
                                                        type="button"
                                                        onClick={() => removeMaterial(material.id)}
                                                        style={{
                                                            marginLeft: "8px",
                                                            padding: "8px 10px",
                                                            border: "1px solid #ef4444",
                                                            borderRadius: "5px",
                                                            background: "#fff",
                                                            color: "#b91c1c",
                                                            cursor: "pointer",
                                                        }}
                                                    >
                                                        Remove
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>

                        <div style={{ marginTop: "16px", display: "flex", justifyContent: "flex-end" }}>
                            <button
                                type="button"
                                onClick={handleSaveMaterialAllocations}
                                style={{
                                    padding: "12px 20px",
                                    background: "#2563eb",
                                    color: "white",
                                    border: "none",
                                    borderRadius: "7px",
                                    fontWeight: 600,
                                    cursor: "pointer",
                                }}
                            >
                                Save Material Allocation
                            </button>
                        </div>

                        {/* WORKERS */}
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

                            {/* SKILLED */}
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

                            {/* UNSKILLED */}
                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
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
                        </div>

                        {/* MATERIAL CONSUMPTION */}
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

                        {/* APPROVAL / REJECTION */}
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
                                            padding: "12px 25px",
                                            background: "#16a34a",
                                            color: "white",
                                            border: "none",
                                            borderRadius: "6px",
                                            cursor: "pointer",
                                            fontWeight: 600,
                                        }}
                                    >
                                        Approve Work Order
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setRejecting(true)}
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
                                        Reject Work Order
                                    </button>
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
                    </div>
                </div>
            </div>
        );
    }

    /* =====================================================
       PENDING WORK ORDER LIST
    ===================================================== */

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

                <h1 style={{ marginTop: "25px" }}>
                    Pending Work Orders
                </h1>

                <p style={{ color: "#64748b" }}>
                    Work orders generated by office staff and waiting for your
                    approval.
                </p>

                {workOrders.length === 0 ? (
                    <div
                        style={{
                            background: "white",
                            padding: "30px",
                            marginTop: "25px",
                            borderRadius: "10px",
                            border: "1px solid #e2e8f0",
                        }}
                    >
                        No work orders are pending approval.
                    </div>
                ) : (
                    <div
                        style={{
                            marginTop: "25px",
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
                                            fontWeight: 600,
                                        }}
                                    >
                                        Review Work Order
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() =>
                                            handleDeleteWorkOrder(workOrder.id)
                                        }
                                        style={{
                                            background: "#dc3545",
                                            color: "#ffffff",
                                            border: "none",
                                            padding: "10px 18px",
                                            borderRadius: "6px",
                                            cursor: "pointer",
                                            fontWeight: 600,
                                            marginLeft: "10px",
                                        }}
                                    >
                                        Delete Work Order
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
