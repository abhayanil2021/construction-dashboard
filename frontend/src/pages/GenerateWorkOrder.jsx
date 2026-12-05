
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { useEffect, useState } from "react";

import API_BASE from "../config/api";

function getField(item, aliases) {
    if (!item) return "";

    const sources = [
        item.row && typeof item.row === "object" ? item.row : null,
        item,
    ].filter(Boolean);

    for (const source of sources) {
        const entries = Object.entries(source);

        for (const alias of aliases) {
            const found = entries.find(
                ([key]) =>
                    key.trim().toLowerCase() ===
                    alias.trim().toLowerCase()
            );

            if (
                found &&
                found[1] !== null &&
                found[1] !== undefined &&
                typeof found[1] !== "object"
            ) {
                return found[1];
            }
        }
    }

    return "";
}

function getDescription(item) {
    return getField(item, [
        "Descriptions",
        "Description",
        "description",
        "Item Description",
        "Item Name",
        "Particulars",
        "Name",
    ]);
}

function getSlNo(item) {
    return getField(item, [
        "Sl.No.",
        "Sl No",
        "Sl. No.",
        "Sl.No",
        "S.No.",
        "Serial No",
        "Serial Number",
        "boqNo",
        "id",
    ]);
}

function getUnit(item) {
    return getField(item, ["Unit", "unit", "UOM", "Units"]);
}

function getQuantity(item) {
    const candidates = [
        item?.boq_quantity,
        item?.row,
        item,
    ].filter(Boolean);

    const normalizedAliases = new Set([
        "qty",
        "quantity",
        "boqqty",
        "boqquantity",
    ]);

    for (const source of candidates) {
        if (typeof source !== "object") continue;

        const entries = Object.entries(source);

        for (const [key, value] of entries) {
            const normalized = key
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "");

            if (
                normalizedAliases.has(normalized) &&
                value !== null &&
                value !== undefined &&
                String(value).trim() !== ""
            ) {
                return value;
            }
        }

        for (const [key, value] of entries) {
            const normalized = key
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "");

            if (
                (normalized.includes("qty") ||
                    normalized.includes("quantity")) &&
                value !== null &&
                value !== undefined &&
                String(value).trim() !== ""
            ) {
                return value;
            }
        }
    }

    return item?.boq_quantity ?? "";
}

function getOriginalRate(item) {
    return getField(item, [
        "Rate",
        "BOQ Rate",
        "boq_rate",
        "rate",
        "Unit Rate",
    ]);
}

function getOriginalAmount(item) {
    return getField(item, [
        "Amount",
        "Total Amount",
        "BOQ Amount",
        "amount",
        "total_amount",
    ]);
}

function getBoqRowId(item) {
    const candidates = [
        item?.boq_row_id,
        item?.boq_line_id,
        item?.row?._boq_row_id,
        item?.row?.boq_row_id,
        item?.row?.boq_line_id,
        item?._boq_row_id,
        item?.index,
    ];

    const value = candidates.find(
        (candidate) =>
            candidate !== null &&
            candidate !== undefined &&
            String(candidate).trim() !== ""
    );

    return value === undefined ? null : String(value).trim();
}

function getBoqAmount(item) {
    const savedAmount = getOriginalAmount(item);

    if (
        savedAmount !== "" &&
        Number.isFinite(Number(savedAmount))
    ) {
        return Number(savedAmount);
    }

    const quantity = Number(getQuantity(item));
    const rate = Number(getOriginalRate(item));

    if (
        !Number.isFinite(quantity) ||
        !Number.isFinite(rate)
    ) {
        return null;
    }

    return quantity * rate;
}

export default function GenerateWorkOrder() {
    const { projectId } = useParams();
    const location = useLocation();
    const navigate = useNavigate();

    const selectedItems = location.state?.selectedItems || [];

    const [siteName, setSiteName] = useState("");
    const [siteLocation, setSiteLocation] = useState("");
    const [projectLoading, setProjectLoading] = useState(true);

    const [contractorName, setContractorName] = useState("");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    const [itemRates, setItemRates] = useState({});
    const [inventoryMaterials, setInventoryMaterials] = useState([]);
    const [materialsLoading, setMaterialsLoading] = useState(true);
    const [materialsError, setMaterialsError] = useState("");
    const [manualMaterialRows, setManualMaterialRows] = useState([]);
    const [selectedInventoryMaterialId, setSelectedInventoryMaterialId] = useState("");
    const [manualMaterialQuantity, setManualMaterialQuantity] = useState("");
    const [loading, setLoading] = useState(false);
    const [generated, setGenerated] = useState(false);
    const [modal, setModal] = useState(null);

    // Load project details
    useEffect(() => {
        let active = true;

        const loadProjectDetails = async () => {
            setProjectLoading(true);

            try {
                const response = await fetch(
                    `${API_BASE}/projects/${encodeURIComponent(projectId)}`
                );

                if (!response.ok) {
                    throw new Error("Could not load project details");
                }

                const project = await response.json();

                if (!active) return;

                setSiteName(
                    project.project_name ||
                    project.site_name ||
                    project.name ||
                    ""
                );

                setSiteLocation(project.location || "");
            } catch (error) {
                console.error("Project details error:", error);

                if (active) {
                    setSiteName("");
                }
            } finally {
                if (active) {
                    setProjectLoading(false);
                }
            }
        };

        if (projectId) {
            loadProjectDetails();
        }

        return () => {
            active = false;
        };
    }, [projectId]);

    // Load the live inventory list so this work order can carry its planned
    // material quantities. Inventory is not deducted until approval.
    useEffect(() => {
        let active = true;
        const loadMaterials = async () => {
            setMaterialsLoading(true);
            setMaterialsError("");
            try {
                const response = await fetch(`${API_BASE}/materials`);
                const result = await response.json();
                if (!response.ok) {
                    throw new Error(result.detail || "Could not load inventory materials");
                }
                if (active) setInventoryMaterials(Array.isArray(result) ? result : []);
            } catch (error) {
                if (active) setMaterialsError(error.message || "Could not load materials");
            } finally {
                if (active) setMaterialsLoading(false);
            }
        };
        loadMaterials();
        return () => { active = false; };
    }, []);

    const itemKey = (item, index) => String(item.id ?? item.boq_line_id ?? getSlNo(item) ?? index);
    const formatNumber = (value) => {
        const n = Number(value);
        return Number.isFinite(n) ? n.toLocaleString("en-IN", { maximumFractionDigits: 3 }) : "—";
    };
    const updateRate = (key, field, value) => {
        setItemRates((prev) => ({ ...prev, [key]: { ...(prev[key] || {}), [field]: value } }));
    };
    
    const amountFor = (item) => {
        const amount = getBoqAmount(item);

        return amount === null
            ? "—"
            : formatNumber(amount);
    };

    const totalAmount = selectedItems.reduce(
        (sum, item) => {
            const amount = getBoqAmount(item);

            return amount === null
                ? sum
                : sum + amount;
        },
        0
    );

    // Material allocations are entered manually by the user and are independent
    // of BOQ descriptions/quantities. BOQ work items remain a separate section.
    const addManualMaterial = () => {
        const materialId = Number(selectedInventoryMaterialId);
        const quantity = Number(String(manualMaterialQuantity).replace(/,/g, "").trim());
        const material = inventoryMaterials.find((item) => Number(item.id) === materialId);

        if (!material || !Number.isFinite(quantity) || quantity <= 0) {
            setModal({
                type: "error",
                title: "Invalid material allocation",
                message: "Select an inventory material and enter a quantity greater than zero.",
            });
            return;
        }

        setManualMaterialRows((current) => {
            const existing = current.find((row) => Number(row.material_id) === materialId);
            if (existing) {
                return current.map((row) =>
                    Number(row.material_id) === materialId
                        ? { ...row, quantity: row.quantity + quantity }
                        : row
                );
            }

            return [
                ...current,
                {
                    material_id: materialId,
                    name: material.name,
                    unit: material.unit || "",
                    stock: Number(material.quantity) || 0,
                    quantity,
                },
            ];
        });

        setSelectedInventoryMaterialId("");
        setManualMaterialQuantity("");
    };

    const updateManualMaterialQuantity = (materialId, value) => {
        const quantity = value === "" ? "" : Number(String(value).replace(/,/g, ""));
        setManualMaterialRows((current) =>
            current.map((row) =>
                Number(row.material_id) === Number(materialId)
                    ? { ...row, quantity: value === "" ? "" : quantity }
                    : row
            )
        );
    };

    const removeManualMaterial = (materialId) => {
        setManualMaterialRows((current) =>
            current.filter((row) => Number(row.material_id) !== Number(materialId))
        );
    };

    const handleGenerate = async (event) => {
        event.preventDefault();

        if (loading || generated) return;

        if (!contractorName.trim()) {
            return setModal({
                type: "error",
                title: "Missing contractor",
                message: "Please enter the contractor name.",
            });
        }

        if (!startDate || !endDate) {
            return setModal({
                type: "error",
                title: "Missing dates",
                message: "Please select both start and end dates.",
            });
        }

        if (endDate < startDate) {
            return setModal({
                type: "error",
                title: "Invalid dates",
                message: "End date cannot be before start date.",
            });
        }

        if (!selectedItems.length) {
            return setModal({
                type: "error",
                title: "No BOQ items",
                message:
                    "Return to the BOQ page and select the items again.",
            });
        }

        // Validate selected BOQ items and rates
        const invalidItems = selectedItems
            .map((item, index) => {
                const key = itemKey(item, index);
                const rawQuantity = getQuantity(item);

                const quantity = Number(
                    String(rawQuantity ?? "")
                        .replace(/,/g, "")
                        .trim()
                );

                const negotiated =
                    itemRates[key]?.negotiableRate;

                const approved =
                    itemRates[key]?.approvedRate;

                const unit = String(
                    getUnit(item) || ""
                )
                    .trim()
                    .toUpperCase();

                const isLumpSum = [
                    "LS",
                    "L/S",
                    "LUMP SUM",
                ].includes(unit);

                const missing = [];

                if (
                    !String(
                        getDescription(item) || ""
                    ).trim()
                ) {
                    missing.push("description");
                }

                if (!unit) {
                    missing.push("unit");
                }

                if (
                    !isLumpSum &&
                    (
                        rawQuantity === "" ||
                        rawQuantity === null ||
                        rawQuantity === undefined ||
                        !Number.isFinite(quantity) ||
                        quantity <= 0
                    )
                ) {
                    missing.push("BOQ quantity");
                }

                const negotiatedNumber = Number(
                    String(negotiated ?? "")
                        .replace(/,/g, "")
                        .trim()
                );

                if (
                    negotiated === undefined ||
                    String(negotiated).trim() === "" ||
                    !Number.isFinite(negotiatedNumber) ||
                    negotiatedNumber < 0
                ) {
                    missing.push("negotiated rate");
                }

                const approvedNumber = Number(
                    String(approved ?? "")
                        .replace(/,/g, "")
                        .trim()
                );

                if (
                    approved === undefined ||
                    String(approved).trim() === "" ||
                    !Number.isFinite(approvedNumber) ||
                    approvedNumber < 0
                ) {
                    missing.push("approved rate");
                }

                return missing.length
                    ? {
                        slNo: getSlNo(item) || index + 1,
                        missing,
                    }
                    : null;
            })
            .filter(Boolean);

        if (invalidItems.length) {
            const details = invalidItems
                .map(
                    (item) =>
                        `Sl.No. ${item.slNo}: ${item.missing.join(", ")}`
                )
                .join("\n");

            return setModal({
                type: "error",
                title: "Check selected BOQ items",
                message:
                    `Some selected rows are incomplete:\n${details}\n\n` +
                    "Check that the selected BOQ row has a valid quantity, " +
                    "and enter both rates here.",
            });
        }

        // Ensure each selected BOQ item has its original row identity
        const itemsWithoutIdentity = selectedItems.filter(
            (item) => getBoqRowId(item) === null
        );

        if (itemsWithoutIdentity.length) {
            return setModal({
                type: "error",
                title: "BOQ row identity missing",
                message:
                    "The selected BOQ items do not contain their original " +
                    "row identity. Return to Assign BOQ Items, refresh the " +
                    "BOQ list, select the items again, and retry.",
            });
        }

        const itemsPayload = selectedItems.map((item, index) => {
            const key = itemKey(item, index);
            const rates = itemRates[key] || {};
            const quantity = Number(
                String(getQuantity(item) ?? "")
                    .replace(/,/g, "")
                    .trim()
            ) || 0;

            const negotiableRate = Number(
                String(rates.negotiableRate ?? "")
                    .replace(/,/g, "")
                    .trim()
            );

            const approvedRate = Number(
                String(rates.approvedRate ?? "")
                    .replace(/,/g, "")
                    .trim()
            );

            return {
                sl_no: String(getSlNo(item)),
                description: String(getDescription(item)),
                unit: String(getUnit(item)),
                quantity,
                boq_rate: Number(getOriginalRate(item) || 0),
                negotiable_rate: negotiableRate,
                approved_rate: approvedRate,
                amount: getBoqAmount(item),
                boq_row_id: getBoqRowId(item),
                boq_line_id: getBoqRowId(item),
            };
        });

        // Allocations are entered manually, regardless of BOQ item descriptions.
        const materialsPayload = manualMaterialRows
            .filter((material) => Number.isFinite(Number(material.quantity)) && Number(material.quantity) > 0)
            .map(({ material_id, quantity }) => ({
                material_id,
                quantity: Number(quantity),
            }));

        if (materialsLoading) {
            return setModal({
                type: "error",
                title: "Materials are still loading",
                message: "Wait for the inventory materials to load, then generate the work order.",
            });
        }

        if (materialsError) {
            return setModal({
                type: "error",
                title: "Inventory unavailable",
                message: materialsError,
            });
        }

        if (materialsPayload.length === 0) {
            return setModal({
                type: "error",
                title: "No materials allocated",
                message: "Manually add at least one inventory material and its required quantity before generating the work order.",
            });
        }

        const insufficientStock = manualMaterialRows.find(
            (material) => Number(material.quantity) > Number(material.stock)
        );
        if (insufficientStock) {
            return setModal({
                type: "error",
                title: "Insufficient stock",
                message:
                    `${insufficientStock.name}: allocation requires ${formatNumber(insufficientStock.quantity)} ` +
                    `${insufficientStock.unit}, but current stock is ${formatNumber(insufficientStock.stock)}.`,
            });
        }

        const payload = {
            project_id: projectId,
            contractor_name: contractorName.trim(),
            start_date: startDate,
            end_date: endDate,

            negotiable_rate: itemsPayload.reduce(
                (sum, item) =>
                    sum +
                    item.quantity * item.negotiable_rate,
                0
            ),

            approved_rate: itemsPayload.reduce(
                (sum, item) =>
                    sum + (Number.isFinite(item.amount) ? item.amount : 0),
                0
            ),

            items: itemsPayload,
            materials: materialsPayload,
        };

        setLoading(true);

        try {
            const response = await fetch(
                `${API_BASE}/generated-work-orders`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify(payload),
                }
            );

            const responseText = await response.text();

            let data = {};

            try {
                data = responseText
                    ? JSON.parse(responseText)
                    : {};
            } catch {
                data = {
                    detail: responseText,
                };
            }

            if (!response.ok) {
                throw new Error(
                    typeof data.detail === "string"
                        ? data.detail
                        : `Server returned HTTP ${response.status}`
                );
            }

            setGenerated(true);

            setModal({
                type: "success",
                title: "Work Order generated",
                message:
                    `Work Order generated successfully` +
                    (
                        data.work_order_id
                            ? ` (ID: ${data.work_order_id})`
                            : ""
                    ) +
                    ".",
            });
        } catch (error) {
            setModal({
                type: "error",
                title: "Generation failed",
                message:
                    error.message ||
                    "Failed to generate the Work Order.",
            });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div style={styles.page}>
            <button
                type="button"
                onClick={() => navigate(-1)}
                style={styles.backButton}
            >
                ← Back to BOQ
            </button>

            <header style={styles.hero}>
                <p style={styles.eyebrow}>
                    WORK ORDER CREATION
                </p>

                <h1 style={styles.pageTitle}>
                    Generate Work Order
                </h1>

                <div style={styles.projectMeta}>
                    <div style={styles.metaCard}>
                        <span style={styles.metaLabel}>
                            Site Name
                        </span>

                        <strong style={styles.metaValue}>
                            {projectLoading
                                ? "Loading site…"
                                : siteName || "Site name unavailable"}
                        </strong>

                        {siteLocation ? (
                            <span style={styles.metaSubtext}>
                                {siteLocation}
                            </span>
                        ) : null}
                    </div>

                    <div style={styles.metaCard}>
                        <span style={styles.metaLabel}>
                            Project ID
                        </span>

                        <strong style={styles.metaValue}>
                            {projectId}
                        </strong>
                    </div>
                </div>
            </header>

            <form onSubmit={handleGenerate}>
                <section style={styles.card}>
                    <h2 style={styles.heading}>
                        Work Order Details
                    </h2>

                    <div style={styles.formGrid}>
                        <label style={styles.label}>
                            Contractor Name

                            <input
                                type="text"
                                value={contractorName}
                                onChange={(event) =>
                                    setContractorName(
                                        event.target.value
                                    )
                                }
                                placeholder="Enter contractor name"
                                style={styles.input}
                            />
                        </label>

                        <label style={styles.label}>
                            Start Date

                            <input
                                type="date"
                                value={startDate}
                                onChange={(event) =>
                                    setStartDate(
                                        event.target.value
                                    )
                                }
                                style={styles.input}
                            />
                        </label>

                        <label style={styles.label}>
                            End Date

                            <input
                                type="date"
                                value={endDate}
                                onChange={(event) =>
                                    setEndDate(
                                        event.target.value
                                    )
                                }
                                style={styles.input}
                            />
                        </label>
                    </div>
                </section>

                <section style={styles.card}>
                    <h2 style={styles.heading}>Manual Material Allocation</h2>
                    <p style={{ color: "#475569", marginTop: "-12px", marginBottom: "20px" }}>
                        Select inventory materials and enter the quantities required for this work order.
                        Allocation is completely independent of the BOQ descriptions and quantities.
                        Stock is deducted only after the work order is approved.
                    </p>

                    {materialsLoading ? (
                        <p>Loading inventory materials…</p>
                    ) : materialsError ? (
                        <p style={{ color: "#b91c1c" }}>{materialsError}</p>
                    ) : inventoryMaterials.length === 0 ? (
                        <p style={{ color: "#b45309" }}>No inventory materials are available. Add materials to inventory first.</p>
                    ) : (
                        <>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "end", marginBottom: "18px" }}>
                                <label style={{ ...styles.label, minWidth: "240px", flex: "2" }}>
                                    Inventory Material
                                    <select
                                        value={selectedInventoryMaterialId}
                                        onChange={(event) => setSelectedInventoryMaterialId(event.target.value)}
                                        style={styles.input}
                                    >
                                        <option value="">Select material</option>
                                        {inventoryMaterials.map((material) => (
                                            <option key={material.id} value={material.id}>
                                                {material.name} — Stock: {formatNumber(material.quantity)} {material.unit || ""}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <label style={{ ...styles.label, minWidth: "150px", flex: "1" }}>
                                    Allocation Quantity
                                    <input
                                        type="number"
                                        min="0.001"
                                        step="any"
                                        value={manualMaterialQuantity}
                                        onChange={(event) => setManualMaterialQuantity(event.target.value)}
                                        placeholder="Enter quantity"
                                        style={styles.input}
                                    />
                                </label>

                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    onClick={addManualMaterial}
                                    disabled={materialsLoading || Boolean(materialsError)}
                                >
                                    Add Material
                                </button>
                            </div>

                            {manualMaterialRows.length === 0 ? (
                                <p style={{ color: "#b45309" }}>No materials added yet. Add each material and its quantity manually.</p>
                            ) : (
                                <div style={styles.tableContainer}>
                                    <table style={{ ...styles.table, minWidth: "680px" }}>
                                        <thead>
                                            <tr>
                                                <th style={styles.th}>Material</th>
                                                <th style={styles.th}>Unit</th>
                                                <th style={styles.th}>Allocated Quantity</th>
                                                <th style={styles.th}>Current Stock</th>
                                                <th style={styles.th}>Action</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {manualMaterialRows.map((material) => (
                                                <tr key={material.material_id}>
                                                    <td style={{ ...styles.td, textAlign: "left" }}>{material.name}</td>
                                                    <td style={styles.td}>{material.unit || "—"}</td>
                                                    <td style={styles.td}>
                                                        <input
                                                            type="number"
                                                            min="0.001"
                                                            step="any"
                                                            value={material.quantity}
                                                            onChange={(event) => updateManualMaterialQuantity(material.material_id, event.target.value)}
                                                            style={{ ...styles.input, maxWidth: "150px", margin: "0 auto" }}
                                                        />
                                                    </td>
                                                    <td style={styles.td}>{formatNumber(material.stock)}</td>
                                                    <td style={styles.td}>
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary"
                                                            onClick={() => removeManualMaterial(material.material_id)}
                                                        >
                                                            Remove
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </>
                    )}
                </section>

                <section style={styles.card}>
                    <h2 style={styles.heading}>
                        Selected BOQ Items
                    </h2>

                    {selectedItems.length === 0 ? (
                        <p>
                            No BOQ items received. Return to the BOQ
                            page and select the items again.
                        </p>
                    ) : (
                        <div style={styles.tableContainer}>
                            <table style={styles.table}>
                                <colgroup>
                                    <col style={{ width: "70px" }} />
                                    <col style={{ width: "420px" }} />
                                    <col style={{ width: "80px" }} />
                                    <col style={{ width: "100px" }} />
                                    <col style={{ width: "155px" }} />
                                    <col style={{ width: "155px" }} />
                                    <col style={{ width: "120px" }} />
                                </colgroup>
                                <thead>
                                    <tr>
                                        <th style={{ ...styles.th, textAlign: "center" }}>Sl. No.</th>
                                        <th style={{ ...styles.th, textAlign: "left" }}>Description</th>
                                        <th style={{ ...styles.th, textAlign: "center" }}>Unit</th>
                                        <th style={{ ...styles.th, textAlign: "center" }}>Quantity</th>
                                        <th style={{ ...styles.th, textAlign: "center" }}>Negotiable Rate</th>
                                        <th style={{ ...styles.th, textAlign: "center" }}>Approved Rate</th>
                                        <th style={{ ...styles.th, textAlign: "center" }}>Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {selectedItems.map((item, index) => {
                                        const key = itemKey(item, index);
                                        const quantity = getQuantity(item);

                                        return (
                                            <tr key={key}>
                                                <td style={styles.td}>{getSlNo(item) || "—"}</td>
                                                <td style={{ ...styles.td, textAlign: "left" }}>
                                                    {getDescription(item) || "—"}
                                                </td>
                                                <td style={styles.td}>{getUnit(item) || "—"}</td>
                                                <td style={styles.td}>
                                                    {quantity === "" || quantity === null || quantity === undefined
                                                        ? "—"
                                                        : formatNumber(String(quantity).replace(/,/g, ""))}
                                                </td>
                                                <td style={styles.td}>
                                                    <input
                                                        style={styles.rateInput}
                                                        type="number"
                                                        min="0"
                                                        step="any"
                                                        value={itemRates[key]?.negotiableRate ?? ""}
                                                        onChange={(event) =>
                                                            updateRate(key, "negotiableRate", event.target.value)
                                                        }
                                                        placeholder="Enter rate"
                                                        aria-label={`Negotiable rate for item ${getSlNo(item) || index + 1}`}
                                                    />
                                                </td>
                                                <td style={styles.td}>
                                                    <input
                                                        style={styles.rateInput}
                                                        type="number"
                                                        min="0"
                                                        step="any"
                                                        value={itemRates[key]?.approvedRate ?? ""}
                                                        onChange={(event) =>
                                                            updateRate(key, "approvedRate", event.target.value)
                                                        }
                                                        placeholder="Enter rate"
                                                        aria-label={`Approved rate for item ${getSlNo(item) || index + 1}`}
                                                    />
                                                </td>
                                                <td style={styles.td}>{amountFor(item)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                <tfoot>
                                    <tr>
                                        <td style={styles.totalCell} colSpan={6}>
                                            Total Work Order Amount (As per BOQ)
                                        </td>
                                        <td style={styles.totalCell}>{formatNumber(totalAmount)}</td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    )}
                </section>

                <div style={styles.actions}>
                    <button
                        type="submit"
                        disabled={loading || generated || selectedItems.length === 0}
                        style={styles.generateButton}
                    >
                        {loading
                            ? "Generating..."
                            : generated
                                ? "Work Order Generated"
                                : "Generate Work Order"}
                    </button>
                </div>
            </form>

            {modal && (
                <div
                    style={styles.overlay}
                    role="presentation"
                >
                    <div
                        style={styles.modal}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="modal-title"
                    >
                        <div
                            style={{
                                ...styles.modalIcon,
                                color:
                                    modal.type === "success"
                                        ? "#16a34a"
                                        : "#dc2626",
                            }}
                        >
                            {modal.type === "success" ? "✓" : "!"}
                        </div>

                        <h2
                            id="modal-title"
                            style={styles.modalTitle}
                        >
                            {modal.title}
                        </h2>

                        <p style={styles.modalMessage}>
                            {modal.message}
                        </p>

                        <button
                            style={styles.modalButton}
                            onClick={() => setModal(null)}
                        >
                            OK
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}

const styles = {
    page: { padding: "30px", background: "#f3f6fb", minHeight: "100vh", fontFamily: "Arial, sans-serif", color: "#111827" },
    hero: { maxWidth: "1100px", margin: "8px auto 30px", padding: "26px 28px", background: "#ffffff", border: "1px solid #dddddd", borderRadius: "16px", textAlign: "center", boxShadow: "none" },
    eyebrow: { margin: "0 0 8px", color: "#64748b", fontSize: "12px", fontWeight: 700, letterSpacing: "0.16em" },
    pageTitle: { textAlign: "center", fontSize: "clamp(30px, 4vw, 46px)", lineHeight: 1.12, margin: "0 0 22px", color: "#0f172a" },
    projectMeta: { display: "flex", justifyContent: "center", alignItems: "stretch", flexWrap: "wrap", gap: "14px" },
    metaCard: { minWidth: "210px", maxWidth: "440px", padding: "12px 20px", background: "#ffffff", border: "1px solid #dddddd", borderRadius: "10px", display: "flex", flexDirection: "column", gap: "5px" },
    metaLabel: { color: "#64748b", fontSize: "12px", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" },
    metaValue: { color: "#111827", fontSize: "18px", overflowWrap: "anywhere" },
    metaSubtext: { color: "#64748b", fontSize: "13px" },
    card: { background: "#fff", border: "1px solid #ddd", borderRadius: "12px", padding: "25px", marginTop: "25px", marginBottom: "25px" },
    heading: { textAlign: "center", marginTop: 0, marginBottom: "30px" },
    formGrid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: "25px", alignItems: "start" },
    label: { display: "flex", flexDirection: "column", gap: "8px", fontWeight: "600" },
    input: { width: "100%", boxSizing: "border-box", padding: "14px", border: "1px solid #999", borderRadius: "4px", fontSize: "16px", marginTop: "10px" },
    tableContainer: { width: "100%", overflowX: "auto" },
    table: { width: "100%", borderCollapse: "collapse", tableLayout: "fixed", minWidth: "1150px", fontFamily: "Arial, Helvetica, sans-serif", fontSize: "14px", color: "#111827" },
    th: { background: "#10182d", color: "#fff", padding: "11px 12px", border: "1px solid #d9dee7", textAlign: "center", verticalAlign: "middle", fontSize: "14px", lineHeight: 1.35, fontWeight: 700, whiteSpace: "normal" },
    td: { padding: "10px 10px", border: "1px solid #d9dee7", verticalAlign: "middle", fontSize: "14px", lineHeight: 1.4, color: "#111827", textAlign: "center", whiteSpace: "normal", overflowWrap: "anywhere" },
    rateInput: { width: "125px", maxWidth: "100%", boxSizing: "border-box", padding: "8px 9px", border: "1px solid #cbd5e1", borderRadius: "6px", fontSize: "14px", fontFamily: "Arial, Helvetica, sans-serif" },
    totalCell: { padding: "15px", border: "1px solid #ddd", fontWeight: "bold", textAlign: "right", background: "#f1f5f9" },
    backButton: { padding: "10px 18px", cursor: "pointer", marginBottom: "15px" },
    actions: { display: "flex", justifyContent: "flex-end", marginTop: "25px", marginBottom: "40px" },
    generateButton: { padding: "15px 28px", fontWeight: "bold", fontSize: "16px", cursor: "pointer" },
    overlay: { position: "fixed", inset: 0, zIndex: 9999, background: "rgba(15, 23, 42, 0.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: "20px" },
    modal: { background: "#fff", borderRadius: "14px", width: "min(450px, 100%)", padding: "28px", boxShadow: "0 20px 60px rgba(0,0,0,0.25)", textAlign: "center" },
    modalIcon: { fontSize: "44px", fontWeight: "bold" },
    modalTitle: { margin: "12px 0" },
    modalMessage: { color: "#475569", lineHeight: 1.5 },
    modalButton: { marginTop: "18px", padding: "12px 28px", border: "none", borderRadius: "8px", background: "#111a2e", color: "#fff", cursor: "pointer", fontWeight: "bold" },
};
