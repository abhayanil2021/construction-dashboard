import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import API_BASE from "../config/api";

export default function AreaManagement() {
    const { projectId, workOrderId } = useParams();
    const navigate = useNavigate();

    const [workOrder, setWorkOrder] = useState(null);
    const [progress, setProgress] = useState([]);
    const [areaDate, setAreaDate] = useState(
        new Date().toISOString().slice(0, 10)
    );
    const [areaValues, setAreaValues] = useState({});
    const [remarks, setRemarks] = useState({});
    const [loading, setLoading] = useState(true);
    const [savingItem, setSavingItem] = useState(null);
    const [error, setError] = useState("");

    const items = useMemo(
        () => (Array.isArray(workOrder?.items) ? workOrder.items : []),
        [workOrder]
    );

    const loadAreaProgress = useCallback(async () => {
        const response = await fetch(
            `${API_BASE}/work-orders/${workOrderId}/area-progress`
        );
        const data = await response.json();
        if (!response.ok) {
            throw new Error(data.detail || "Could not load area history.");
        }
        setProgress(Array.isArray(data) ? data : []);
    }, [workOrderId]);

    const loadWorkOrder = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const response = await fetch(
                `${API_BASE}/generated-work-order/${workOrderId}`
            );
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.detail || "Could not load this work order.");
            }
            const header = data.header || {};
            if (
                String(header.project_id ?? projectId) !== String(projectId)
            ) {
                throw new Error("This work order does not belong to the selected project.");
            }
            if (String(header.status || "").toLowerCase() !== "approved") {
                throw new Error("Area management is available only for approved work orders.");
            }
            setWorkOrder({ ...header, items: data.items || [] });
            await loadAreaProgress();
        } catch (err) {
            console.error("AREA MANAGEMENT LOAD ERROR:", err);
            setError(err.message || "Failed to load area management.");
        } finally {
            setLoading(false);
        }
    }, [projectId, workOrderId, loadAreaProgress]);

    useEffect(() => {
        loadWorkOrder();
    }, [loadWorkOrder]);

    const progressForItem = (itemId) =>
        progress.filter(
            (entry) =>
                Number(entry.generated_work_order_item_id) === Number(itemId)
        );

    const coveredForItem = (itemId) =>
        progressForItem(itemId).reduce(
            (sum, entry) => sum + Number(entry.area_covered || 0),
            0
        );

    const saveProgress = async (item) => {
        const value = areaValues[item.id];
        const daily = Number(value);
        if (value === undefined || value === "" || !Number.isFinite(daily) || daily <= 0) {
            setError("Enter a positive area completed for this BOQ item.");
            return;
        }

        const total = Number(item.quantity || 0);
        const previous = coveredForItem(item.id);
        const remaining = total - previous;
        if (daily > remaining + 0.000001) {
            setError(
                `Daily area cannot exceed remaining quantity (${Math.max(0, remaining)} ${item.unit || ""}).`
            );
            return;
        }

        setSavingItem(item.id);
        setError("");
        try {
            const response = await fetch(
                `${API_BASE}/work-orders/${workOrderId}/area-progress`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        generated_work_order_item_id: item.id,
                        entry_date: areaDate,
                        area_covered: daily,
                        remarks: remarks[item.id] || "",
                    }),
                }
            );
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.detail || "Failed to save daily area.");
            }
            await loadAreaProgress();
            setAreaValues((prev) => ({ ...prev, [item.id]: "" }));
            setRemarks((prev) => ({ ...prev, [item.id]: "" }));
        } catch (err) {
            console.error("SAVE AREA PROGRESS ERROR:", err);
            setError(err.message || "Failed to save area progress.");
        } finally {
            setSavingItem(null);
        }
    };

    const deleteEntry = async (entryId) => {
        if (!window.confirm("Delete this area progress entry?")) return;
        setError("");
        try {
            const response = await fetch(
                `${API_BASE}/work-orders/area-progress/${entryId}`,
                { method: "DELETE" }
            );
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.detail || "Could not delete area entry.");
            }
            await loadAreaProgress();
        } catch (err) {
            setError(err.message || "Could not delete area entry.");
        }
    };

    const card = {
        background: "#fff",
        border: "1px solid #e2e8f0",
        borderRadius: "12px",
        padding: "24px",
        marginBottom: "20px",
    };
    const input = {
        width: "100%",
        boxSizing: "border-box",
        padding: "10px 12px",
        border: "1px solid #cbd5e1",
        borderRadius: "6px",
        fontSize: "15px",
    };
    const th = {
        background: "#0f172a",
        color: "white",
        padding: "10px",
        textAlign: "left",
        fontSize: "13px",
    };
    const td = {
        padding: "10px",
        borderBottom: "1px solid #e2e8f0",
        verticalAlign: "top",
    };

    return (
        <main style={{ minHeight: "100vh", background: "#f1f5f9", padding: "30px 4%", fontFamily: "Inter, sans-serif" }}>
            <div style={{ maxWidth: "1250px", margin: "0 auto" }}>
                <button
                    type="button"
                    onClick={() => navigate("/engineer/work-orders")}
                    style={{ marginBottom: "20px", padding: "10px 18px", border: "1px solid #cbd5e1", background: "white", borderRadius: "7px", cursor: "pointer" }}
                >
                    ← Back to Approved Work Orders
                </button>

                <section style={{ ...card, textAlign: "center" }}>
                    <h1 style={{ fontSize: "clamp(28px, 4vw, 48px)", margin: "0 0 12px", color: "#0f172a" }}>
                        Area Management
                    </h1>
                    {workOrder && (
                        <div style={{ color: "#475569", fontSize: "17px" }}>
                            <strong>Work Order:</strong> #{workOrder.id}
                            {" · "}<strong>Project:</strong> {workOrder.project_id}
                            {" · "}<strong>Contractor:</strong> {workOrder.contractor_name || "-"}
                        </div>
                    )}
                </section>

                {error && (
                    <div role="alert" style={{ background: "#fee2e2", color: "#991b1b", padding: "14px", borderRadius: "8px", marginBottom: "18px" }}>
                        {error}
                    </div>
                )}

                {loading ? (
                    <section style={card}>Loading work order and area progress…</section>
                ) : !workOrder ? (
                    <section style={card}>Work order could not be loaded.</section>
                ) : (
                    <>
                        <section style={card}>
                            <h2 style={{ marginTop: 0 }}>Daily Area Entry</h2>
                            <label style={{ display: "block", fontWeight: 600, marginBottom: "8px" }}>Entry Date</label>
                            <input type="date" value={areaDate} onChange={(e) => setAreaDate(e.target.value)} style={{ ...input, maxWidth: "280px", marginBottom: "20px" }} />

                            {items.length === 0 ? (
                                <p>No BOQ work items are attached to this work order.</p>
                            ) : (
                                <div style={{ overflowX: "auto" }}>
                                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                                        <thead>
                                            <tr>
                                                {["BOQ SI", "Description", "Unit", "Total Qty", "Completed", "Remaining", "Today's Area", "Remarks", "Action"].map((heading) => (
                                                    <th key={heading} style={th}>{heading}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {items.map((item, index) => {
                                                const total = Number(item.quantity || 0);
                                                const covered = coveredForItem(item.id);
                                                const remaining = Math.max(0, total - covered);
                                                return (
                                                    <tr key={item.id}>
                                                        <td style={td}>{item.sl_no || index + 1}</td>
                                                        <td style={{ ...td, minWidth: "190px" }}>{item.description || "-"}</td>
                                                        <td style={td}>{item.unit || "-"}</td>
                                                        <td style={td}>{total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
                                                        <td style={td}>{covered.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
                                                        <td style={td}>{remaining.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</td>
                                                        <td style={{ ...td, minWidth: "125px" }}>
                                                            <input type="number" min="0" step="any" value={areaValues[item.id] ?? ""} onChange={(e) => setAreaValues((prev) => ({ ...prev, [item.id]: e.target.value }))} style={input} placeholder="Area" />
                                                        </td>
                                                        <td style={{ ...td, minWidth: "150px" }}>
                                                            <input value={remarks[item.id] ?? ""} onChange={(e) => setRemarks((prev) => ({ ...prev, [item.id]: e.target.value }))} style={input} placeholder="Optional remark" />
                                                        </td>
                                                        <td style={td}>
                                                            <button type="button" disabled={savingItem === item.id || remaining <= 0} onClick={() => saveProgress(item)} style={{ padding: "9px 12px", border: 0, borderRadius: "6px", background: "#0f766e", color: "white", cursor: "pointer", whiteSpace: "nowrap" }}>
                                                                {savingItem === item.id ? "Saving…" : "Save Area"}
                                                            </button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>

                        <section style={card}>
                            <h2 style={{ marginTop: 0 }}>Area Progress History</h2>
                            {progress.length === 0 ? (
                                <p style={{ color: "#64748b" }}>No area progress entries have been recorded for this work order.</p>
                            ) : (
                                <div style={{ overflowX: "auto" }}>
                                    <table style={{ width: "100%", borderCollapse: "collapse" }}>
                                        <thead>
                                            <tr>
                                                {["Date", "BOQ SI", "Work Item", "Area Covered", "Remarks", "Action"].map((heading) => (
                                                    <th key={heading} style={th}>{heading}</th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {progress.map((entry) => {
                                                const item = items.find((x) => Number(x.id) === Number(entry.generated_work_order_item_id));
                                                return (
                                                    <tr key={entry.id}>
                                                        <td style={td}>{entry.entry_date || "-"}</td>
                                                        <td style={td}>{item?.sl_no || "-"}</td>
                                                        <td style={td}>{item?.description || "-"}</td>
                                                        <td style={td}>{Number(entry.area_covered || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })} {item?.unit || ""}</td>
                                                        <td style={td}>{entry.remarks || "-"}</td>
                                                        <td style={td}>
                                                            <button type="button" onClick={() => deleteEntry(entry.id)} style={{ padding: "7px 11px", background: "#dc2626", color: "white", border: 0, borderRadius: "5px", cursor: "pointer" }}>Delete</button>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    </>
                )}
            </div>
        </main>
    );
}
