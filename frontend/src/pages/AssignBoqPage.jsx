import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import API_BASE from "../config/api";

export default function AssignBoqPage() {
    const navigate = useNavigate();
    const { projectId } = useParams();

    const [columns, setColumns] = useState([]);
    const [rows, setRows] = useState([]);
    const [search, setSearch] = useState("");
    const [selectedItems, setSelectedItems] = useState([]);
    const [usedRowIds, setUsedRowIds] = useState([]);
    const [legacyUsedSlNos, setLegacyUsedSlNos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelled = false;

        const loadBoqData = async () => {
            setLoading(true);
            setError("");

            try {
                const [boqResponse, usedResponse] = await Promise.all([
                    fetch(`${API_BASE}/boq-sheet/${projectId}/BOQ`),
                    fetch(`${API_BASE}/used-boq-items/${projectId}`)
                ]);

                if (!boqResponse.ok) {
                    throw new Error("Could not load BOQ items.");
                }
                if (!usedResponse.ok) {
                    throw new Error("Could not load used BOQ items.");
                }

                const boqData = await boqResponse.json();
                const usedData = await usedResponse.json();

                if (cancelled) return;

                setColumns(boqData.columns || []);
                setRows(boqData.rows || []);
                setUsedRowIds(usedData.used_boq_row_ids || []);
                setLegacyUsedSlNos(usedData.legacy_used_boq_items || []);
            } catch (err) {
                if (!cancelled) {
                    console.error(err);
                    setError(err.message || "Failed to load BOQ.");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        loadBoqData();
        return () => { cancelled = true; };
    }, [projectId]);

    const getSlNo = (row) =>
        String(row["Sl.No."] ?? row["Sl No"] ?? row["Sl. No."] ?? "").trim();
    const getBoqQuantity = (row) => {
        if (!row || typeof row !== "object") return "";
        const entries = Object.entries(row);
        const preferred = ["qty", "quantity", "boqqty", "boqquantity"];
        for (const wanted of preferred) {
            const match = entries.find(([key]) =>
                key.toLowerCase().replace(/[^a-z0-9]/g, "") === wanted
            );
            if (match && match[1] !== null && match[1] !== undefined && String(match[1]).trim() !== "") {
                return match[1];
            }
        }
        const fuzzy = entries.find(([key, value]) => {
            const normalized = key.toLowerCase().replace(/[^a-z0-9]/g, "");
            return (normalized.includes("qty") || normalized.includes("quantity")) &&
                value !== null && value !== undefined && String(value).trim() !== "";
        });
        return fuzzy ? fuzzy[1] : "";
    };

    const isUsed = (row) => {
        const rowId = String(row["_boq_row_id"] || "").trim();
        const slNo = getSlNo(row);
        return (
            (rowId && usedRowIds.includes(rowId)) ||
            legacyUsedSlNos.includes(slNo)
        );
    };

    const hasValidBoqQuantity = (row) => {
        const unit = String(row?.Unit ?? row?.unit ?? row?.UOM ?? "")
            .trim()
            .toUpperCase();
        if (["LS", "L/S", "LUMP SUM"].includes(unit)) return true;

        const raw = getBoqQuantity(row);
        if (raw === null || raw === undefined) return false;
        const normalized = String(raw).replace(/,/g, "").trim();
        if (!normalized || ["—", "-", "–", "N/A", "NA"].includes(normalized.toUpperCase())) {
            return false;
        }
        const quantity = Number(normalized);
        return Number.isFinite(quantity) && quantity > 0;
    };

    const filteredRows = rows
        .map((row, originalIndex) => ({ row, originalIndex }))
        .filter(({ row }) =>
            columns.some((col) =>
                String(row[col] ?? "")
                    .toLowerCase()
                    .includes(search.toLowerCase())
            )
        );

    const toggleSelection = (row, originalIndex, checked) => {
        if (isUsed(row)) return;

        if (checked && !hasValidBoqQuantity(row)) {
            setError(
                `BOQ item ${getSlNo(row) || originalIndex + 1} cannot be selected because its BOQ quantity is missing or invalid. Correct the quantity in the uploaded BOQ and upload it again.`
            );
            return;
        }

        const rowId = String(row["_boq_row_id"] || "").trim();
        if (!rowId) {
            setError(
                "This BOQ row has no unique identity. Refresh the BOQ data or contact the administrator."
            );
            return;
        }

        if (checked) {
            setSelectedItems((previous) => [
                ...previous.filter((item) => item.index !== originalIndex),
                {
                    index: originalIndex,
                    row,
                    boq_row_id: rowId
                }
            ]);
        } else {
            setSelectedItems((previous) =>
                previous.filter((item) => item.index !== originalIndex)
            );
        }
    };

    return (
        <div style={{ padding: "40px" }}>
            <button onClick={() => navigate(-1)}>← Back</button>
            <h1>Assign BOQ Items</h1>
            <p>Project: <strong>{projectId}</strong></p>

            <input
                type="text"
                placeholder="Search BOQ Items..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{
                    width: "400px",
                    maxWidth: "100%",
                    padding: "10px",
                    marginTop: "20px",
                    marginBottom: "20px",
                    borderRadius: "8px",
                    border: "1px solid #ccc"
                }}
            />

            <div style={{
                display: "flex",
                gap: "20px",
                marginBottom: "15px",
                flexWrap: "wrap"
            }}>
                <span><strong>Selected:</strong> {selectedItems.length}</span>
                <span style={{ color: "#888" }}>
                    <strong>Locked:</strong> {
                        rows.filter(isUsed).length
                    }
                </span>
            </div>

            {error && (
                <div style={{
                    padding: "14px",
                    marginBottom: "15px",
                    color: "#991b1b",
                    background: "#fee2e2",
                    borderRadius: "8px"
                }}>
                    {error}
                    <button
                        onClick={() => setError("")}
                        style={{ marginLeft: "12px" }}
                    >
                        Dismiss
                    </button>
                </div>
            )}

            {loading ? (
                <p>Loading BOQ items...</p>
            ) : (
                <div style={{ overflowX: "auto", marginTop: "20px" }}>
                    <table style={{
                        width: "100%",
                        borderCollapse: "collapse",
                        background: "white"
                    }}>
                        <thead>
                            <tr>
                                <th>Select</th>
                                <th>Sl. No.</th>
                                <th>Description</th>
                                <th>BOQ Qty</th>
                                <th>Unit</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredRows.map(({ row, originalIndex }) => {
                                const locked = isUsed(row);
                                const validQuantity = hasValidBoqQuantity(row);
                                const cannotSelect = locked || !validQuantity;
                                const selectedItem = selectedItems.find(
                                    (item) => item.index === originalIndex
                                );
                                const selected = Boolean(selectedItem);

                                return (
                                    <tr
                                        key={row["_boq_row_id"] || originalIndex}
                                        style={{
                                            borderBottom: "1px solid #e5e7eb",
                                            background: locked ? "#eeeeee" : "white",
                                            opacity: cannotSelect ? 0.55 : 1,
                                            color: locked ? "#777" : !validQuantity ? "#b45309" : "#111"
                                        }}
                                    >
                                        <td style={{ textAlign: "center" }}>
                                            <input
                                                type="checkbox"
                                                checked={selected}
                                                disabled={cannotSelect}
                                                onChange={(e) =>
                                                    toggleSelection(
                                                        row,
                                                        originalIndex,
                                                        e.target.checked
                                                    )
                                                }
                                            />
                                        </td>
                                        <td style={{ textAlign: "center", padding: "10px" }}>
                                            {getSlNo(row)}
                                        </td>
                                        <td style={{
                                            minWidth: "420px",
                                            padding: "10px",
                                            textAlign: "left"
                                        }}>
                                            {row["Descriptions"]}
                                        </td>
                                        <td style={{ textAlign: "center", padding: "10px" }}>
                                            {getBoqQuantity(row) || "—"}
                                        </td>
                                        <td style={{ textAlign: "center", padding: "10px" }}>
                                            {row["Unit"]}
                                        </td>
                                        <td style={{
                                            textAlign: "center",
                                            fontWeight: 600,
                                            color: locked ? "#888" : !validQuantity ? "#b45309" : "#16803c"
                                        }}>
                                            {locked
                                                ? "Already Used"
                                                : !validQuantity
                                                    ? "Missing BOQ Quantity"
                                                    : "Available"}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>

                    {filteredRows.length === 0 && (
                        <p style={{ textAlign: "center", padding: "25px" }}>
                            No BOQ items found.
                        </p>
                    )}

                    <div style={{ marginTop: "30px", textAlign: "right" }}>
                        <button
                            disabled={selectedItems.length === 0}
                            style={{
                                padding: "12px 24px",
                                background: selectedItems.length ? "#2563eb" : "#9ca3af",
                                color: "white",
                                border: "none",
                                borderRadius: "8px",
                                cursor: selectedItems.length ? "pointer" : "not-allowed",
                                fontWeight: 600
                            }}
                            onClick={() => {
                                const itemsWithIdentity = selectedItems.map((item) => {
                                    const rowId = String(
                                        item.boq_row_id ??
                                        item.row?._boq_row_id ??
                                        ""
                                    ).trim();

                                    const row = item.row || {};
                                    const boqQuantity = getBoqQuantity(row);

                                    return {
                                        ...item,
                                       
                                        boq_quantity: boqQuantity,
                                        boq_row_id: rowId,
                                        boq_line_id: rowId,
                                        index: item.index
                                    };
                                });

                                const missingIdentity = itemsWithIdentity.some(
                                    (item) => !item.boq_row_id
                                );

                                if (missingIdentity) {
                                    setError(
                                        "One or more selected BOQ items have no row identity. Refresh the BOQ list and select them again."
                                    );
                                    return;
                                }

                                console.log(
                                    "Selected BOQ items being passed to Generate Work Order:",
                                    itemsWithIdentity.map((item) => ({
                                        sl_no: item.row?.["Sl.No."] ?? item.row?.["Sl No"],
                                        boq_quantity: item.boq_quantity,
                                        boq_row_id: item.boq_row_id
                                    }))
                                );

                                navigate(
                                    `/work-orders/${projectId}/create`,
                                    { state: { selectedItems: itemsWithIdentity } }
                                );
                            }}
                        >
                            Save Selection ({selectedItems.length})
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
