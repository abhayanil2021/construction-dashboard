import React, { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import API_BASE from "../config/api";

const ui = {
  page: { minHeight: "100vh", background: "#eef2f7", color: "#101828", padding: "14px 22px 40px", boxSizing: "border-box", fontFamily: "Inter, Arial, sans-serif" },
  shell: { maxWidth: "1350px", minHeight: "calc(100vh - 54px)", margin: "0 auto", background: "#f1f5f9", borderLeft: "1px solid #dce3ec", borderRight: "1px solid #dce3ec" },
  topbar: { minHeight: "96px", background: "#10182d", color: "#fff", padding: "18px 48px", display: "flex", alignItems: "center", gap: "18px", boxSizing: "border-box" },
  panel: { background: "#fff", border: "1px solid #dfe6ef", borderRadius: "18px", boxShadow: "0 2px 3px rgba(16,24,40,0.04)" },
  button: { border: "1px solid #2563eb", background: "#2563eb", color: "#fff", borderRadius: "9px", padding: "11px 18px", fontWeight: 700, fontSize: "14px", cursor: "pointer" },
  mutedButton: { border: "1px solid #d5deea", background: "#fff", color: "#263247", borderRadius: "9px", padding: "11px 16px", fontWeight: 700, fontSize: "14px", cursor: "pointer" },
  dangerButton: { border: "1px solid #dc2626", background: "#dc2626", color: "#fff", borderRadius: "9px", padding: "11px 16px", fontWeight: 700, fontSize: "14px", cursor: "pointer" },
};

export default function BoqPage({ selectionMode = false }) {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [file, setFile] = useState(null);
  const [boqUploaded, setBoqUploaded] = useState(false);
  const [boqFilename, setBoqFilename] = useState("");
  const [selectedSheet, setSelectedSheet] = useState("");
  const [sheetData, setSheetData] = useState([]);
  const [columns, setColumns] = useState([]);
  const [search, setSearch] = useState("");
  const [selectedItems, setSelectedItems] = useState([]);
  const [usedBoqRowIds, setUsedBoqRowIds] = useState([]);
  const [legacyUsedBoqItems, setLegacyUsedBoqItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  const loadUsedBoqItems = async () => {
    try {
      const response = await fetch(`${API_BASE}/used-boq-items/${projectId}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not load used BOQ items");
      setUsedBoqRowIds(data.used_boq_row_ids || []);
      setLegacyUsedBoqItems(data.legacy_used_boq_items || []);
    } catch (error) {
      console.error("Used BOQ lookup failed:", error);
      setUsedBoqRowIds([]);
      setLegacyUsedBoqItems([]);
      alert("Could not verify previously used BOQ rows. Refresh before selecting items.");
    }
  };

  const getSheetData = async (sheet) => {
    if (!sheet) return;
    const response = await fetch(`${API_BASE}/boq-sheet/${projectId}/${encodeURIComponent(sheet)}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || "Could not load BOQ sheet");
    setSelectedSheet(sheet);
    setColumns(data.columns || []);
    setSheetData(data.rows || []);
    if (data.warnings?.length) console.warn("BOQ parser warnings:", data.warnings);
  };

  const loadBoqInfo = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const response = await fetch(`${API_BASE}/boq-sheets/${projectId}`, { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not check this project's BOQ");
      if (data.error || !data.sheets?.length) {
        setBoqUploaded(false);
        setBoqFilename("");
        setSelectedSheet("");
        setSheetData([]);
        setColumns([]);
        return;
      }
      const primarySheet = data.boq_sheet || data.sheets[0];
      setBoqUploaded(true);
      setBoqFilename(data.filename || "Existing workbook");
      await getSheetData(primarySheet);
    } catch (error) {
      console.error("BOQ lookup failed:", error);
      setBoqUploaded(false);
      setBoqFilename("");
      setSelectedSheet("");
      setSheetData([]);
      setColumns([]);
      setLoadError(error.message || "Could not load BOQ information");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setFile(null);
    setSelectedItems([]);
    setSheetData([]);
    setColumns([]);
    setSearch("");
    setUsedBoqRowIds([]);
    setLegacyUsedBoqItems([]);
    loadBoqInfo();
    loadUsedBoqItems();

  }, [projectId]);

  const uploadBoq = async () => {
    if (!file) return alert("Choose an Excel or PDF BOQ file first.");
    try {
      setLoading(true);
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetch(`${API_BASE}/upload-boq/${projectId}`, { method: "POST", body: formData });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || data.error || "BOQ upload failed");
      setFile(null);
      setSelectedItems([]);
      setBoqUploaded(true);
      setBoqFilename(data.filename || file.name);
      const primarySheet = data.boq_sheet || data.sheets?.[0];
      await loadUsedBoqItems();
      if (primarySheet) await getSheetData(primarySheet);
      else await loadBoqInfo();
      alert(data.message || "BOQ uploaded successfully");
    } catch (error) {
      console.error("BOQ upload failed:", error);
      alert(error.message || "Could not upload BOQ");
    } finally {
      setLoading(false);
    }
  };

  const deleteBoq = async () => {
    if (!window.confirm(`Delete the BOQ workbook currently stored for project ${projectId}?`)) return;
    try {
      setLoading(true);
      const response = await fetch(`${API_BASE}/delete-boq/${projectId}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not delete BOQ");
      setBoqUploaded(false);
      setBoqFilename("");
      setSelectedSheet("");
      setSheetData([]);
      setColumns([]);
      setSelectedItems([]);
      setUsedBoqRowIds([]);
      setLegacyUsedBoqItems([]);
      setFile(null);
      setSearch("");
      alert(data.message || "BOQ deleted successfully");
      await loadBoqInfo();
    } catch (error) {
      console.error("BOQ delete failed:", error);
      alert(error.message || "Could not delete BOQ");
    } finally {
      setLoading(false);
    }
  };

  const filteredRows = sheetData.filter((row) =>
    columns.some((column) => String(row[column] ?? "").toLowerCase().includes(search.toLowerCase()))
  );

  const toggleRowSelection = (row) => {
    const rowId = String(row._boq_row_id || "").trim();
    if (!rowId) return alert("This BOQ row has no unique identity. Refresh or re-upload the BOQ before selecting it.");
    if (usedBoqRowIds.includes(rowId)) return;
    setSelectedItems((current) => {
      if (current.some((item) => item.id === rowId)) return current.filter((item) => item.id !== rowId);
      return [...current, { id: rowId, boq_row_id: rowId, row, boqNo: String(row["Sl.No."] ?? "").trim(), boq_line_id: row.boq_line_id || row.boqLineId || "" }];
    });
  };

  return (
    <main style={ui.page}>
      <div style={ui.shell}>
        <header style={ui.topbar}>
          <div style={{ width: "52px", height: "52px", borderRadius: "12px", background: "#2563eb", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "27px", flexShrink: 0 }}>🏗️</div>
          <div>
            <div style={{ fontSize: "22px", fontWeight: 800, letterSpacing: "-0.02em" }}>Srusti Engineers</div>
            <div style={{ marginTop: "4px", color: "#aebbd0", fontSize: "12px", letterSpacing: "0.1em" }}>DAILY PROGRESS DASHBOARD</div>
          </div>
        </header>
        <div style={{ ...ui.wrap, padding: "38px clamp(18px, 3vw, 42px)" }}>
        <div style={{ textAlign: "center", margin: "0 auto 30px" }}>
          <div style={{ color: "#8190a5", fontSize: "14px", marginBottom: "10px" }}>Home › Project Master › {projectId}</div>
          <h1 style={{ margin: "0 0 8px", fontSize: "32px", lineHeight: 1.2, color: "#101828", fontWeight: 750, letterSpacing: "-0.7px" }}>BOQ Management</h1>
          <div style={{ color: "#64748b", fontSize: "16px" }}>Bill of Quantities <span style={{ color: "#98a2b3" }}>for</span> <strong style={{ color: "#344054" }}>{projectId}</strong></div>
          <div style={{ display: "inline-block", marginTop: "14px", padding: "7px 13px", borderRadius: "7px", background: "#fff", border: "1px solid #dfe6ef", color: boqUploaded ? "#15803d" : "#64748b", fontSize: "13px", fontWeight: 700 }}>
            {loading ? "Checking BOQ..." : boqUploaded ? "BOQ uploaded" : "No BOQ uploaded"}
          </div>
        </div>

        <section style={{ ...ui.panel, padding: "22px 26px", marginBottom: "18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
            <div>
              <h2 style={{ margin: 0, fontSize: "18px", color: "#172033" }}>{boqUploaded ? "Current BOQ workbook" : "Upload a BOQ workbook"}</h2>
              <p style={{ margin: "5px 0 0", color: "#667085", fontSize: "14px" }}>Supported formats only: .xlsx, .xls, .xlsm, .xlsb or .pdf</p>
            </div>
          </div>
          {boqUploaded && (
            <div style={{ background: "#f8fafc", border: "1px solid #e4e7ec", borderRadius: "8px", padding: "12px 14px", marginBottom: "16px", display: "flex", flexWrap: "wrap", gap: "8px 28px" }}>
              <div><div style={{ color: "#667085", fontSize: "11px", fontWeight: 700, textTransform: "uppercase" }}>File stored on server</div><div style={{ marginTop: "4px", fontWeight: 700, overflowWrap: "anywhere" }}>{boqFilename}</div></div>
            </div>
          )}
          <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
            <input type="file" accept=".xlsx,.xls,.xlsm,.xlsb,.pdf" onChange={(event) => setFile(event.target.files?.[0] || null)} disabled={loading} style={{ maxWidth: "100%", padding: "8px", border: "1px solid #d0d5dd", borderRadius: "7px", background: "#fff" }} />
            <button onClick={uploadBoq} disabled={loading || !file} style={{ ...ui.button, opacity: loading || !file ? 0.5 : 1, cursor: loading || !file ? "not-allowed" : "pointer" }}>{loading ? "Please wait..." : "Upload BOQ"}</button>
            {boqUploaded && <button onClick={deleteBoq} disabled={loading} style={{ ...ui.dangerButton, opacity: loading ? 0.55 : 1, cursor: loading ? "not-allowed" : "pointer" }}>Delete workbook</button>}
            {file && <span style={{ color: "#475467", fontSize: "13px", flexBasis: "100%" }}>Selected file: {file.name}</span>}
          </div>
          {!boqUploaded && !loading && <p style={{ margin: "14px 0 0", color: "#667085", fontSize: "13px" }}>No Excel workbook is currently registered for this project.</p>}
          {loadError && <p style={{ margin: "12px 0 0", color: "#b42318", fontSize: "13px" }}>Could not verify BOQ: {loadError}</p>}
        </section>

        {boqUploaded && sheetData.length > 0 && (
          <>
            <section style={{ ...ui.panel, padding: "16px 20px", marginBottom: "14px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
              <input type="search" placeholder="Search descriptions, quantities, rates..." value={search} onChange={(event) => setSearch(event.target.value)} style={{ width: "100%", maxWidth: "520px", boxSizing: "border-box", padding: "11px 13px", border: "1px solid #d0d5dd", borderRadius: "7px", fontSize: "14px", outlineColor: "#1f5eff" }} />
              <span style={{ color: "#475467", fontSize: "13px", fontWeight: 600 }}>{filteredRows.length.toLocaleString()} of {sheetData.length.toLocaleString()} items</span>
            </section>
            {selectionMode && legacyUsedBoqItems.length > 0 && <section style={{ border: "1px solid #fdb022", background: "#fffaeb", color: "#93370d", borderRadius: "8px", padding: "12px 15px", marginBottom: "14px", fontSize: "13px" }}>Some older Work Orders contain BOQ items without unique row IDs. Repeated serial numbers may be ambiguous. New Work Orders use unique row IDs.</section>}
            <section style={{ ...ui.panel, overflow: "hidden" }}>
              <div style={{ overflowX: "auto", maxHeight: "680px" }}>
                <table style={{ width: "100%", minWidth: selectionMode ? "1050px" : "900px", borderCollapse: "collapse", tableLayout: "fixed", fontFamily: "Arial, Helvetica, sans-serif", fontSize: "14px", color: "#111827" }}>
                  <colgroup>{selectionMode && <col style={{ width: "72px" }} />}{columns.map((column) => <col key={column} style={{ width: column === "Sl.No." ? "80px" : column === "Descriptions" ? "420px" : column === "Unit" ? "90px" : column === "Qty" ? "110px" : column === "Rate" ? "110px" : column === "Amount" ? "140px" : "150px" }} />)}</colgroup>
                  <thead style={{ position: "sticky", top: 0, zIndex: 1 }}><tr>{selectionMode && <th style={{ background: "#10182d", color: "#ffffff", padding: "11px 10px", border: "1px solid #d9dee7", textAlign: "center", fontSize: "14px", fontWeight: 700 }}>Select</th>}{columns.map((column) => <th key={column} style={{ background: "#10182d", color: "#ffffff", padding: "11px 12px", border: "1px solid #d9dee7", textAlign: column === "Descriptions" || column === "Description" ? "left" : "center", verticalAlign: "middle", fontSize: "14px", lineHeight: 1.35, fontWeight: 700, whiteSpace: "normal" }}>{column === "Descriptions" ? "Description" : column}</th>)}</tr></thead>
                  <tbody>{filteredRows.map((row, rowIndex) => {
                    const rowId = String(row._boq_row_id || "").trim();
                    const isUsed = Boolean(rowId) && usedBoqRowIds.includes(rowId);
                    const isSelected = selectedItems.some((item) => item.id === rowId);
                    const isSelectable = Boolean(rowId) && ["Unit", "Qty", "Rate", "Amount"].every((key) => String(row[key] ?? "").trim() !== "-");
                    return <tr key={rowId || `${selectedSheet}-${rowIndex}`} style={{ background: isUsed ? "#f2f4f7" : rowIndex % 2 === 0 ? "#fff" : "#fafbfc", color: isUsed ? "#667085" : "#172033" }}>
                      {selectionMode && <td style={{ textAlign: "center", padding: "10px 8px", border: "1px solid #d9dee7", fontSize: "14px" }}>{isSelectable && <input type="checkbox" checked={isSelected} disabled={isUsed} onChange={() => toggleRowSelection(row)} title={isUsed ? "Already used" : "Select this BOQ row"} />}{isUsed && <div style={{ fontSize: "10px", fontWeight: 700 }}>Used</div>}</td>}
                      {columns.map((column) => <td key={column} style={{ padding: "10px 10px", border: "1px solid #d9dee7", fontWeight: 400, fontSize: "14px", color: "#111827", textAlign: column === "Descriptions" || column === "Description" ? "center" : "center", whiteSpace: "normal", overflowWrap: "anywhere", verticalAlign: "middle", lineHeight: 1.4, background: isUsed ? "#f1f3f6" : rowIndex % 2 === 0 ? "#ffffff" : "#f8fafc" }}>{row[column] === null || row[column] === undefined || row[column] === "" ? "-" : typeof row[column] === "number" ? row[column].toLocaleString() : row[column]}</td>)}
                    </tr>;
                  })}{filteredRows.length === 0 && <tr><td colSpan={columns.length + (selectionMode ? 1 : 0)} style={{ padding: "28px", textAlign: "center", color: "#667085" }}>No BOQ items match your search.</td></tr>}</tbody>
                </table>
              </div>
            </section>
          </>
        )}

        {boqUploaded && sheetData.length === 0 && !loading && <section style={{ ...ui.panel, padding: "24px", color: "#667085" }}>The workbook exists, but no BOQ rows were found in the selected sheet.</section>}
        {!boqUploaded && !loading && !loadError && <section style={{ ...ui.panel, padding: "28px", textAlign: "center" }}><div style={{ fontSize: "16px", fontWeight: 700, color: "#344054" }}>No BOQ uploaded</div><p style={{ color: "#667085", margin: "7px 0 0", fontSize: "14px" }}>Choose an Excel workbook above to add the BOQ for this project.</p></section>}

        {selectionMode && boqUploaded && <section style={{ ...ui.panel, padding: "16px 20px", marginTop: "16px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}><div style={{ color: "#344054" }}><strong>Selected items:</strong> {selectedItems.length}</div><button disabled={selectedItems.length === 0} onClick={() => navigate(`/work-orders/${projectId}/generate`, { state: { selectedItems } })} style={{ ...ui.button, opacity: selectedItems.length === 0 ? 0.5 : 1, cursor: selectedItems.length === 0 ? "not-allowed" : "pointer" }}>Generate Work Orders ({selectedItems.length})</button></section>}
        </div>
      </div>
    </main>
  );
}
