import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import API_BASE from "../config/api";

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
    const [approvedWorkOrders, setApprovedWorkOrders] = useState([]);
    const [approvedLoading, setApprovedLoading] = useState(false);
    const [selectedWorkOrder, setSelectedWorkOrder] = useState(null);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [remark, setRemark] = useState("");

    const [materials, setMaterials] = useState([]);
    const [selectedMaterials, setSelectedMaterials] = useState([]);
    const [allocationSaveStatus, setAllocationSaveStatus] = useState("idle");
    const allocationSaveQueue = useRef(Promise.resolve());
    const allocationSaveSequence = useRef(0);

    const [materialsLoading, setMaterialsLoading] = useState(true);

    const [skilledWorkers, setSkilledWorkers] = useState(0);
    const [semiSkilledWorkers, setSemiSkilledWorkers] = useState(0);
    const [unskilledWorkers, setUnskilledWorkers] = useState(0);

    /* =====================================================
       LOAD WORK ORDERS
    ===================================================== */

    useEffect(() => {
        if (workOrderId) {
            fetchWorkOrder(workOrderId);
        } else {
            fetchPendingWorkOrders();
            fetchApprovedWorkOrders();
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
       LOAD APPROVED WORK ORDERS
    ===================================================== */

    const fetchApprovedWorkOrders = async () => {
        try {
            setApprovedLoading(true);

            let response = await fetch(
                `${API_BASE}/site-engineer/approved-work-orders`
            );
            let data = await response.json();

            // Compatibility fallback for backend versions without this endpoint.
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
                        String(order.status || "").trim().toLowerCase() === "approved"
                    )
                    : [];
            } else if (!response.ok) {
                throw new Error(
                    data.detail || "Failed to load approved work orders."
                );
            }

            setApprovedWorkOrders(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error("LOAD APPROVED WORK ORDERS ERROR:", err);
            setError(err.message || "Failed to load approved work orders.");
        } finally {
            setApprovedLoading(false);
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

            setSemiSkilledWorkers(
                Number(
                    header.semi_skilled_workers ??
                        header.semi_skilled_worker_count ??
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

    // Autosave edited material allocations so browser/session expiry does
    // not discard the engineer's work. Requests are serialized in edit order.
    useEffect(() => {
        const orderId = selectedWorkOrder?.id;
        if (!orderId || selectedMaterials.length === 0) return;

        const materialsToSave = selectedMaterials
            .filter((material) => Number(material.quantity) > 0)
            .map((material) => ({
                material_id: Number(material.id),
                quantity: Number(material.quantity),
            }));

        // Never send an empty list from autosave: stale UI state must not clear
        // previously stored allocations.
        if (materialsToSave.length === 0) {
            setAllocationSaveStatus("protected");
            return;
        }

        const sequence = ++allocationSaveSequence.current;
        setAllocationSaveStatus("pending");
        const timer = window.setTimeout(() => {
            setAllocationSaveStatus("saving");
            const request = allocationSaveQueue.current
                .catch(() => undefined)
                .then(() => fetch(
                    `${API_BASE}/site-engineer/work-orders/${orderId}/materials`,
                    {
                        method: "PUT",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ materials: materialsToSave }),
                    }
                ));
            allocationSaveQueue.current = request;

            request.then(async (response) => {
                const result = await response.json();
                if (!response.ok) {
                    throw new Error(result.detail || "Material auto-save failed.");
                }
                if (sequence === allocationSaveSequence.current) {
                    setAllocationSaveStatus("saved");
                }
            }).catch((err) => {
                console.error("MATERIAL ALLOCATION AUTO-SAVE:", err);
                if (sequence === allocationSaveSequence.current) {
                    setAllocationSaveStatus("error");
                }
            });
        }, 700);

        return () => window.clearTimeout(timer);
    }, [selectedMaterials, selectedWorkOrder?.id]);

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

    const increaseSemiSkilledWorkers = () => {
        setSemiSkilledWorkers((previous) => previous + 1);
    };

    const decreaseSemiSkilledWorkers = () => {
        setSemiSkilledWorkers((previous) => Math.max(0, previous - 1));
    };

    /* =====================================================
       SAVE MATERIAL ALLOCATION
    ===================================================== */

    const saveMaterialAllocation = async () => {
        if (!selectedWorkOrder) {
            return false;
        }

        const materials = selectedMaterials
            .filter((material) => Number(material.quantity) > 0)
            .map((material) => ({
                material_id: Number(material.id),
                quantity: Number(material.quantity),
            }));

        if (materials.length === 0) {
            throw new Error("No positive material quantities. Existing saved allocations have been preserved.");
        }

        const payload = { materials };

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
            throw new Error(data.detail || "Failed to save material allocations.");
        }
        return true;
    };

    const handleSaveMaterialsOnly = async () => {
        try {
            setError("");
            await saveMaterialAllocation();
            alert("Material allocations saved.");
            await fetchWorkOrder(selectedWorkOrder.id);
        } catch (err) {
            console.error("SAVE MATERIAL ALLOCATION ERROR:", err);
            setError(err.message || "Failed to save material allocations.");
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

            const response = await fetch(
                `${API_BASE}/site-engineer/work-orders/${selectedWorkOrder.id}/approve`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        skilled_workers: Number(skilledWorkers) || 0,
                        semi_skilled_workers: Number(semiSkilledWorkers) || 0,
                        unskilled_workers: Number(unskilledWorkers) || 0,
                        remark: remark.trim(),
                        materials: selectedMaterials
                            .filter((material) => Number(material.quantity) > 0)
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
                                        color: "#0f172a",
                                        fontSize: "clamp(28px, 4vw, 42px)",
                                        fontWeight: 700,
                                        lineHeight: 1.2,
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
                        <h2
                            style={{
                                margin: "0 0 20px",
                                color: "#0f172a",
                                fontSize: "24px",
                                fontWeight: 700,
                                lineHeight: 1.25,
                            }}
                        >
                            Work Order Details
                        </h2>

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
                                    color: "#0f172a",
                                    fontSize: "24px",
                                    fontWeight: 700,
                                    lineHeight: 1.25,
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
                                                width: "7%",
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
                                                width: "15%",
                                                textAlign: "center",
                                            }}
                                        >
                                            Quantity
                                        </th>
                                        <th
                                            style={{
                                                ...thStyle,
                                                width: "17%",
                                                textAlign: "center",
                                            }}
                                        >
                                            Negotiated Rate
                                        </th>
                                        <th
                                            style={{
                                                ...thStyle,
                                                width: "18%",
                                                textAlign: "center",
                                            }}
                                        >
                                            Approved Rate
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
                                                        ₹{Number(item.negotiable_rate ?? item.negotiated_rate ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
                                                    </td>
                                                    <td
                                                        style={{
                                                            ...tdStyle,
                                                            textAlign: "center",
                                                        }}
                                                    >
                                                        ₹{Number(item.approved_rate ?? 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}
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
                                    marginBottom: "20px",
                                    color: "#0f172a",
                                    fontSize: "24px",
                                    fontWeight: 700,
                                    lineHeight: 1.25,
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
                                    color: "#0f172a",
                                    fontSize: "24px",
                                    fontWeight: 700,
                                    lineHeight: 1.25,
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

                            {/* SEMI-SKILLED */}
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
                                <span style={{ fontSize: "18px", fontWeight: 600 }}>
                                    Semi-Skilled Workers
                                </span>
                                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                    <span style={{ minWidth: "50px", textAlign: "center", fontSize: "20px", fontWeight: 600 }}>
                                        {semiSkilledWorkers}
                                    </span>
                                    <button type="button" onClick={increaseSemiSkilledWorkers} style={{ ...actionButtonStyle, background: "#16a34a" }}>
                                        +
                                    </button>
                                    <button type="button" onClick={decreaseSemiSkilledWorkers} style={{ ...actionButtonStyle, background: "#dc2626" }}>
                                        −
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* REMARK AND APPROVAL */}
                        <div
                            style={{
                                marginTop: "40px",
                                borderTop: "1px solid #e2e8f0",
                                paddingTop: "25px",
                            }}
                        >
                            <label style={{ display: "block", fontWeight: 600, marginBottom: "8px" }}>
                                Remark
                            </label>
                            <textarea
                                value={remark}
                                onChange={(event) => setRemark(event.target.value)}
                                rows={4}
                                placeholder="Enter site engineer remark (optional)"
                                style={{
                                    display: "block",
                                    width: "100%",
                                    marginBottom: "20px",
                                    padding: "12px",
                                    boxSizing: "border-box",
                                    border: "1px solid #cbd5e1",
                                    borderRadius: "6px",
                                    font: "inherit",
                                    resize: "vertical",
                                }}
                            />
                            <div style={{ fontSize: "13px", color: allocationSaveStatus === "error" ? "#b91c1c" : "#64748b", marginBottom: "12px" }}>
                                {allocationSaveStatus === "pending" || allocationSaveStatus === "saving"
                                    ? "Saving material allocations…"
                                    : allocationSaveStatus === "saved"
                                    ? "Material allocations saved"
                                    : allocationSaveStatus === "protected"
                                    ? "Existing saved allocations are protected"
                                    : allocationSaveStatus === "error"
                                    ? "Auto-save failed. Please use Save Material Allocation and check your connection."
                                    : ""}
                            </div>
                            {String(selectedWorkOrder.status || "").toLowerCase() === "approved" ? (
                                <button
                                    type="button"
                                    onClick={handleSaveMaterialsOnly}
                                    style={{
                                        padding: "12px 25px",
                                        background: "#2563eb",
                                        color: "white",
                                        border: "none",
                                        borderRadius: "6px",
                                        cursor: "pointer",
                                        fontWeight: 600,
                                    }}
                                >
                                    Save Material Allocation
                                </button>
                            ) : (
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
                <h1 style={{ marginTop: "25px", marginBottom: "10px", fontSize: "32px", lineHeight: 1.2, fontWeight: 700, letterSpacing: "-0.6px", color: "#0f172a" }}>
                    Pending Work Orders
                </h1>

                <p style={{ color: "#64748b", fontSize: "16px", lineHeight: 1.5, marginTop: 0, marginBottom: "22px" }}>
                    Review and approve work orders submitted by office staff.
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
                                        <h2 style={{ margin: 0, fontSize: "21px", lineHeight: 1.3, fontWeight: 650, color: "#1e293b" }}>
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
                                            "repeat(auto-fit, minmax(160px, 1fr))",
                                        gap: "16px",
                                        marginTop: "22px",
                                    }}
                                >
                                    <div>
                                        <strong style={{ color: "#64748b", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.06em" }}>Contractor</strong>
                                        <p style={{ margin: "6px 0 0", color: "#1e293b", fontSize: "15px", fontWeight: 600 }}>
                                            {workOrder.contractor_name || "-"}
                                        </p>
                                    </div>

                                    <div>
                                        <strong style={{ color: "#64748b", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.06em" }}>Start Date</strong>
                                        <p style={{ margin: "6px 0 0", color: "#1e293b", fontSize: "15px" }}>
                                            {workOrder.start_date || "-"}
                                        </p>
                                    </div>

                                    <div>
                                        <strong style={{ color: "#64748b", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.06em" }}>End Date</strong>
                                        <p style={{ margin: "6px 0 0", color: "#1e293b", fontSize: "15px" }}>
                                            {workOrder.end_date || "-"}
                                        </p>
                                    </div>

                                    <div>
                                        <strong style={{ color: "#64748b", fontSize: "12px", textTransform: "uppercase", letterSpacing: "0.06em" }}>Work Order Value</strong>
                                        <p style={{ margin: "6px 0 0", color: "#1e293b", fontSize: "15px", fontWeight: 600 }}>
                                            ₹{Number(workOrder.rate || 0).toLocaleString("en-IN")}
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

                <section
                    style={{
                        marginTop: "35px",
                        background: "white",
                        padding: "25px",
                        borderRadius: "10px",
                        border: "1px solid #e2e8f0",
                    }}
                >
                    <h1 style={{ marginTop: 0, marginBottom: "10px", fontSize: "30px", lineHeight: 1.2, fontWeight: 700, letterSpacing: "-0.5px", color: "#0f172a" }}>Approved Work Orders</h1>
                    <p style={{ color: "#64748b", fontSize: "15px", lineHeight: 1.5, marginTop: 0, marginBottom: "20px" }}>
                        Material consumption is available only after a work order is approved.
                    </p>

                    {approvedLoading ? (
                        <p>Loading approved work orders...</p>
                    ) : approvedWorkOrders.length === 0 ? (
                        <p>No approved work orders found.</p>
                    ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "15px" }}>
                            {approvedWorkOrders.map((workOrder) => (
                                <div
                                    key={`approved-${workOrder.id}`}
                                    style={{
                                        padding: "20px",
                                        border: "1px solid #e2e8f0",
                                        borderRadius: "8px",
                                        display: "flex",
                                        flexWrap: "wrap",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        gap: "15px",
                                    }}
                                >
                                    <div>
                                        <h3 style={{ margin: "0 0 8px", fontSize: "19px", lineHeight: 1.3, fontWeight: 650, color: "#1e293b" }}>
                                            Work Order #{workOrder.id}
                                        </h3>
                                        <div style={{ color: "#64748b", fontSize: "14px", lineHeight: 1.5 }}>
                                            Project: {workOrder.project_id || "-"}
                                            {" · "}Contractor: {workOrder.contractor_name || "-"}
                                        </div>
                                        <div style={{ marginTop: "6px", color: "#15803d", fontWeight: 600 }}>
                                            {workOrder.status || "Approved"}
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() =>
                                            navigate(`/engineer/work-orders/${workOrder.id}`)
                                        }
                                        style={{
                                            padding: "12px 20px",
                                            background: "#2563eb",
                                            color: "#fff",
                                            border: "none",
                                            borderRadius: "7px",
                                            cursor: "pointer",
                                            fontWeight: 600,
                                        }}
                                    >
                                        Manage Materials
                                    </button>

                                    <div
                                        style={{
                                            display: "flex",
                                            flexDirection: "column",
                                            alignItems: "stretch",
                                            gap: "10px",
                                            minWidth: "230px",
                                        }}
                                    >
                                    <button
                                        type="button"
                                        onClick={() =>
                                            navigate(
                                                `/work-orders/${workOrder.project_id}/${workOrder.id}/material`
                                            )
                                        }
                                        style={{
                                            padding: "12px 20px",
                                            background: "#f59e0b",
                                            color: "#fff",
                                            border: "none",
                                            borderRadius: "7px",
                                            cursor: "pointer",
                                            fontWeight: 600,
                                        }}
                                    >
                                        📦 Material Consumption →
                                    </button>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                navigate(
                                                    `/work-orders/${workOrder.project_id}/${workOrder.id}/area-management`
                                                )
                                            }
                                            style={{
                                                padding: "12px 20px",
                                                background: "#0f766e",
                                                color: "#fff",
                                                border: "none",
                                                borderRadius: "7px",
                                                cursor: "pointer",
                                                fontWeight: 600,
                                            }}
                                        >
                                            📐 Manage Area →
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}
