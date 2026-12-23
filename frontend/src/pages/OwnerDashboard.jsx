import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

const API_BASE = import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000";

const styles = {
  page: { minHeight: "100vh", background: "#eef2f7", color: "#101828", padding: "14px 22px 40px", boxSizing: "border-box", fontFamily: "Inter, Arial, sans-serif" },
  shell: { maxWidth: "1450px", margin: "0 auto", background: "#f1f5f9", borderLeft: "1px solid #dce3ec", borderRight: "1px solid #dce3ec", minHeight: "calc(100vh - 54px)" },
  topbar: { minHeight: "88px", background: "#10182d", color: "#fff", padding: "18px 34px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" },
  content: { padding: "28px clamp(16px, 3vw, 38px)" },
  panel: { background: "#fff", border: "1px solid #dfe6ef", borderRadius: "14px", padding: "18px 20px", boxShadow: "0 2px 3px rgba(16,24,40,0.04)" },
  title: { margin: 0, fontSize: "25px", color: "#101828", fontWeight: 750 },
  subtitle: { margin: "6px 0 0", fontSize: "14px", color: "#667085" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "14px", marginBottom: "18px" },
  label: { color: "#667085", fontSize: "11px", fontWeight: 700, letterSpacing: ".06em", textTransform: "uppercase" },
  value: { color: "#101828", fontSize: "27px", fontWeight: 750, marginTop: "8px" },
  control: { width: "100%", boxSizing: "border-box", border: "1px solid #d0d5dd", borderRadius: "7px", padding: "10px 12px", fontSize: "14px", background: "#fff", color: "#101828" },
  button: { border: "1px solid #2563eb", background: "#2563eb", color: "#fff", borderRadius: "8px", padding: "10px 15px", fontWeight: 700, fontSize: "13px", cursor: "pointer" },
  tableWrap: { overflowX: "auto", width: "100%" },
  table: { width: "100%", minWidth: "850px", borderCollapse: "collapse", tableLayout: "auto", fontFamily: "Arial, Helvetica, sans-serif", fontSize: "14px", color: "#111827" },
  th: { background: "#10182d", color: "#fff", padding: "11px 12px", border: "1px solid #d9dee7", textAlign: "center", verticalAlign: "middle", fontSize: "14px", lineHeight: 1.35, fontWeight: 700, whiteSpace: "nowrap" },
  td: { padding: "10px 12px", border: "1px solid #d9dee7", textAlign: "center", verticalAlign: "middle", fontSize: "14px", lineHeight: 1.4, whiteSpace: "normal" },
  sectionTitle: { margin: "0 0 14px", fontSize: "22px", fontWeight: 750, color: "#172033", textAlign: "center" },
  muted: { color: "#667085", fontSize: "13px" },
};


const number = (value) => Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 3 });
const TABLE_PAGE_SIZE = 40;
function TablePagination({ page, setPage, total }) {
  const pageCount = Math.max(1, Math.ceil(total / TABLE_PAGE_SIZE));
  if (total <= TABLE_PAGE_SIZE) return null;
  return (
    <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 12, paddingTop: 12, color: "#667085", fontSize: 13 }}>
      <span>{(page - 1) * TABLE_PAGE_SIZE + 1}–{Math.min(page * TABLE_PAGE_SIZE, total)} of {number(total)}</span>
      <button type="button" disabled={page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} style={{ ...styles.button, opacity: page <= 1 ? 0.5 : 1 }}>Previous</button>
      <button type="button" disabled={page >= pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))} style={{ ...styles.button, opacity: page >= pageCount ? 0.5 : 1 }}>Next</button>
    </div>
  );
}

const date = (value) => value ? new Date(value).toLocaleDateString("en-IN") : "—";

function toIsoDate(value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = text.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
  if (dmyMatch) return `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return "";
  const yyyy = parsed.getFullYear();
  const mm = String(parsed.getMonth() + 1).padStart(2, "0");
  const dd = String(parsed.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function matchesDateFilter(day, fromDate, toDate) {
  if (!fromDate && !toDate) return true;
  if (!day) return false;
  if (fromDate && day < fromDate) return false;
  if (toDate && day > toDate) return false;
  return true;
}

function matchesWorkOrderDateFilter(row, fromDate, toDate) {
  if (!fromDate && !toDate) return true;

  const start = toIsoDate(row.start_date);
  const end = toIsoDate(row.end_date);
  const created = toIsoDate(row.created_at);
  const approved = toIsoDate(row.approved_at);
  const lastConsumed = toIsoDate(row.last_consumption_date);

  if (start || end) {
    const rangeStart = start || end;
    const rangeEnd = end || start;
    if (fromDate && rangeEnd < fromDate) return false;
    if (toDate && rangeStart > toDate) return false;
    return true;
  }

  const fallbackDay = created || approved || lastConsumed;
  return matchesDateFilter(fallbackDay, fromDate, toDate);
}

function downloadCsv(rows, filename) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const csv = [headers.map(escape).join(","), ...rows.map((row) => headers.map((key) => escape(row[key])).join(","))].join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function OwnerDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const [materialFilter, setMaterialFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [sitePage, setSitePage] = useState(1);
  const [inventoryPage, setInventoryPage] = useState(1);
  const [consumptionPage, setConsumptionPage] = useState(1);
  const navigate = useNavigate();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");


  const loadDashboard = async () => {
    setLoading(true);
    setError("");
    try {
      const token = sessionStorage.getItem("token");
      if (!token) {
        sessionStorage.clear();
        navigate("/login", { replace: true });
        return;
      }

      const response = await fetch(`${API_BASE}/owner/material-overview`, {
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();
      if (response.status === 401) {
        sessionStorage.clear();
        navigate("/login", { replace: true });
        return;
      }
      if (!response.ok) throw new Error(result.detail || "Could not load owner dashboard");
      setData(result);
    } catch (err) {
      setError(err.message || "Could not connect to the server");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadDashboard(); }, []);

  const materialOptions = useMemo(() => {
    const rows = data?.site_materials || [];
    return [...new Map(rows.map((row) => [String(row.material_id), { id: String(row.material_id), name: row.material_name }])).values()]
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data]);

  const filteredSiteMaterials = useMemo(() => (data?.site_materials || []).filter((row) => {
    const projectMatch = projectFilter === "all" || row.project_id === projectFilter;
    const materialMatch = materialFilter === "all" || String(row.material_id) === materialFilter;
    const dateMatch = matchesWorkOrderDateFilter(row, fromDate, toDate);
    const query = search.trim().toLowerCase();
    const searchMatch = !query || [
      row.project_name, row.project_id, row.location, row.material_name, row.contractor_name, row.work_order_id, row.status, row.boq_summary
    ].some((value) => String(value ?? "").toLowerCase().includes(query));
    return projectMatch && materialMatch && dateMatch && searchMatch;
  }), [data, projectFilter, materialFilter, search, fromDate, toDate]);

  const filteredInventory = useMemo(() => (data?.inventory || []).filter((row) => {
    const query = search.trim().toLowerCase();
    return !query || `${row.name} ${row.unit}`.toLowerCase().includes(query);
  }), [data, search]);

  const filteredTransactions = useMemo(() => (data?.recent_consumption || []).filter((row) => {
    const projectMatch = projectFilter === "all" || row.project_id === projectFilter;
    const materialMatch = materialFilter === "all" || String(row.material_id) === materialFilter;
    const query = search.trim().toLowerCase();

    const day = toIsoDate(row.entry_date);
    const dateMatch = matchesDateFilter(day, fromDate, toDate);

    const searchMatch = !query || [
      row.project_name, row.project_id, row.location, row.material_name, row.contractor_name, row.remarks, row.work_order_id, row.boq_summary
    ].some((value) => String(value ?? "").toLowerCase().includes(query));
    return projectMatch && materialMatch && searchMatch && dateMatch;
  }), [data, projectFilter, materialFilter, search, fromDate, toDate]);

  useEffect(() => {
    setSitePage(1);
    setInventoryPage(1);
    setConsumptionPage(1);
  }, [projectFilter, materialFilter, search, fromDate, toDate]);

  const sitePageRows = filteredSiteMaterials.slice((sitePage - 1) * TABLE_PAGE_SIZE, sitePage * TABLE_PAGE_SIZE);
  const inventoryPageRows = filteredInventory.slice((inventoryPage - 1) * TABLE_PAGE_SIZE, inventoryPage * TABLE_PAGE_SIZE);
  const consumptionPageRows = filteredTransactions.slice((consumptionPage - 1) * TABLE_PAGE_SIZE, consumptionPage * TABLE_PAGE_SIZE);

  const summary = data?.summary || {};
  
  return (
    <main style={styles.page}>
      <div style={styles.shell}>
        <header style={styles.topbar}>
          <div style={{ display: "flex", gap: "14px", alignItems: "center" }}>
            
            <div style={{ width: 48, height: 48, borderRadius: 11, background: "#2563eb", display: "grid", placeItems: "center", fontSize: 25 }}>🏗️</div>
            <div>
              <div style={{ fontSize: 21, fontWeight: 800 }}>Srusti Engineers</div>
              <div style={{ color: "#aebbd0", fontSize: 11, letterSpacing: ".12em", marginTop: 3 }}>OWNER CONTROL CENTRE</div>
            </div>
          </div>
            
          <div style={{ display: "flex", gap: "10px", marginLeft: "auto" }}>
            {sessionStorage.getItem("role") === "admin" && (
              <button 
                type="button" 
                onClick={() => navigate("/admin")} 
                style={{ 
                  ...styles.button,
                  background: "#fff",
                  color: "#10182d",
                  borderColor: "#d5deea"
                }}
              >
                ← Admin Dashboard
              </button>
            )}

            <button
              type="button"
              onClick={loadDashboard}
              style={{ 
                ...styles.button,
                background: "#fff",
                color: "#10182d",
                borderColor: "#d5deea" 
              }}
            >
                {"\u21BB"} Refresh data
            </button>
            
          </div>
        </header>

        <div style={styles.content}>
          <div style={{ marginBottom: 22 }}>
            <div style={{ color: "#8190a5", fontSize: 13, marginBottom: 8 }}>Home › Owner Dashboard</div>
            <h1 style={styles.title}>Company-wide Material Overview</h1>
            <p style={styles.subtitle}>Explore material inventory, site allocations and recorded consumption across projects.</p>
          </div>

          {error && <div style={{ ...styles.panel, color: "#b42318", marginBottom: 16 }}>Could not load dashboard: {error}</div>}
          {loading && <div style={styles.panel}>Loading company material data…</div>}

          {!loading && data && <>
            <div style={styles.grid}>
              {[
                ["TOTAL PROJECTS", summary.project_count],
                ["ACTIVE PROJECTS", summary.active_project_count],
                ["MATERIAL TYPES", summary.material_count],
                ["WORK ORDERS", summary.work_order_count],
                ["CONSUMPTION ENTRIES", summary.consumption_entry_count],
              ].map(([label, value]) => (
                <section key={label} style={styles.panel}>
                  <div style={styles.label}>{label}</div>
                  <div style={styles.value}>{number(value)}</div>
                </section>
              ))}
            </div>

            <section style={{ ...styles.panel, marginBottom: 18 }}>
              <h2 style={styles.sectionTitle}>Find a site, material or contractor</h2>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 12 }}>
                <div>
                  <label style={{ ...styles.label, display: "block", marginBottom: 4 }}>Site</label>
                  <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} style={styles.control}>
                    <option value="all">All sites</option>
                    {(data.projects || []).map((project) => <option key={project.project_id} value={project.project_id}>{project.project_name || project.project_id} — {project.project_id}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ ...styles.label, display: "block", marginBottom: 4 }}>Material</label>
                  <select value={materialFilter} onChange={(e) => setMaterialFilter(e.target.value)} style={styles.control}>
                    <option value="all">All materials</option>
                    {materialOptions.map((material) => <option key={material.id} value={material.id}>{material.name}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ ...styles.label, display: "block", marginBottom: 4 }}>Search</label>
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search site, material, contractor, WO…" style={styles.control} />
                </div>
                <div>
                  <label style={{ ...styles.label, display: "block", marginBottom: 4 }}>From Date</label>
                  <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} style={styles.control} aria-label="From Date" />
                </div>
                <div>
                  <label style={{ ...styles.label, display: "block", marginBottom: 4 }}>To Date</label>
                  <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} style={styles.control} aria-label="To Date" />
                </div>
              
              </div>
              {(projectFilter !== "all" || materialFilter !== "all" || search || fromDate || toDate) && (
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setProjectFilter("all");
                      setMaterialFilter("all");
                      setSearch("");
                      setFromDate("");
                      setToDate("");
                    }}
                    style={{
                      ...styles.button,
                      background: "#fff",
                      color: "#10182d",
                      borderColor: "#d0d5dd",
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </section>

            <section style={{ ...styles.panel, marginBottom: 18 }}>
              <div style={{ position: "relative", display: "flex", justifyContent: "center", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14, minHeight: 40 }}>
                <div style={{ textAlign: "center" }}>
                  <h2 style={{ ...styles.sectionTitle, marginBottom: 4 }}>Central inventory</h2>
                  <div style={styles.muted}>Current quantity in the shared materials inventory. This is not a purchase-receipt ledger.</div>
                </div>
                </div>
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead><tr>{["Material"].map((h) => <th key={h} style={styles.th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {inventoryPageRows.map((row) => <tr key={row.id}>
                      <td style={styles.td}>{row.name}</td>
                    </tr>)}
                    {!filteredInventory.length && <tr><td colSpan="3" style={{ ...styles.td, textAlign: "center", color: "#667085" }}>No inventory materials match this search.</td></tr>}
                  </tbody>
                </table>
              </div>
              <TablePagination page={inventoryPage} setPage={setInventoryPage} total={filteredInventory.length} />
            </section>

            <section style={{ ...styles.panel, marginBottom: 18 }}>
              <div style={{ position: "relative", display: "flex", justifyContent: "center", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14, minHeight: 40 }}>
                <div style={{ textAlign: "center" }}>
                  <h2 style={{ ...styles.sectionTitle, marginBottom: 4 }}>Site-wise material flow</h2>
                  <div style={styles.muted}>Unconsumed allocation = allocated quantity minus recorded consumption. It is not a verified physical stock count.</div>
                </div>
                <button style={{ ...styles.button, position: "absolute", right: 0 }} onClick={() => downloadCsv(filteredSiteMaterials.map((r) => ({
                  Site: r.project_name,
                  "Project ID": r.project_id,
                  Location: r.location,
                  Material: r.material_name,
                  Unit: r.unit,
                  Contractor: r.contractor_name,
                  "Work order": r.work_order_id,
                  "BOQ summary": r.boq_summary || "—",
                  Status: r.status,
                  Allocated: r.allocated_quantity,
                  Consumed: r.consumed_quantity,
                  "Unconsumed allocation": r.unconsumed_allocation,
                })), "owner-site-material-flow.csv")}>Export CSV</button>
              </div>
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead><tr>{["Site / Project", "Material", "Contractor", "Work order", "BOQ Items Summary", "Status", "Allocated", "Consumed", "Unconsumed Allocation"].map((h) => <th key={h} style={styles.th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {sitePageRows.map((row) => <tr key={`${row.work_order_id}-${row.material_id}`}>
                      <td style={styles.td}><strong>{row.project_name || row.project_id}</strong><div style={styles.muted}>{row.project_id}{row.location ? ` · ${row.location}` : ""}</div></td>
                      <td style={styles.td}>{row.material_name}<div style={styles.muted}>{row.unit || "—"}</div></td>
                      <td style={styles.td}>{row.contractor_name || "—"}</td>
                      <td style={styles.td}>
                        WO-{row.work_order_id}
                        {(row.start_date || row.end_date) && (
                          <div style={styles.muted}>
                            {row.start_date ? date(row.start_date) : "—"} – {row.end_date ? date(row.end_date) : "—"}
                          </div>
                        )}
                      </td>
                      <td style={styles.td}>{row.boq_summary || "—"}</td>
                      <td style={styles.td}>{row.status || "—"}</td>
                      <td style={styles.td}>{number(row.allocated_quantity)}</td>
                      <td style={styles.td}>{number(row.consumed_quantity)}</td>
                      <td style={styles.td}><strong>{number(row.unconsumed_allocation)}</strong></td>
                    </tr>)}
                    {!filteredSiteMaterials.length && <tr><td colSpan="9" style={{ ...styles.td, textAlign: "center", color: "#667085" }}>No site allocations match the selected filters.</td></tr>}
                  </tbody>
                </table>
              </div>
              <TablePagination page={sitePage} setPage={setSitePage} total={filteredSiteMaterials.length} />
            </section>

            <section style={styles.panel}>
              <div style={{ position: "relative", display: "flex", justifyContent: "center", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 14, minHeight: 40 }}>
                <div style={{ textAlign: "center" }}>
                  <h2 style={{ ...styles.sectionTitle, marginBottom: 4 }}>Recent material consumption</h2>
                  <div style={styles.muted}>Daily consumption entries recorded against generated work orders.</div>
                </div>
                <button style={{ ...styles.button, position: "absolute", right: 0 }} onClick={() => downloadCsv(filteredTransactions.map((r) => ({
                  Date: r.entry_date,
                  Site: r.project_name,
                  "Project ID": r.project_id,
                  Material: r.material_name,
                  Unit: r.unit,
                  Quantity: r.material_consumed_qty,
                  Contractor: r.contractor_name,
                  "Work order": r.work_order_id,
                  "BOQ summary": r.boq_summary || "—",
                  Remarks: r.remarks
                })), "owner-consumption-history.csv")}>Export CSV</button>
              </div>
              <div style={styles.tableWrap}>
                <table style={styles.table}>
                  <thead><tr>{["Date", "Site", "Material", "Quantity consumed", "Contractor", "Work order", "BOQ Items Summary", "Remarks"].map((h) => <th key={h} style={styles.th}>{h}</th>)}</tr></thead>
                  <tbody>
                    {consumptionPageRows.map((row) => <tr key={row.id}>
                      <td style={styles.td}>{date(row.entry_date)}</td>
                      <td style={styles.td}>{row.project_name || row.project_id}<div style={styles.muted}>{row.project_id}</div></td>
                      <td style={styles.td}>{row.material_name} ({row.unit || "—"})</td>
                      <td style={styles.td}>{number(row.material_consumed_qty)}</td>
                      <td style={styles.td}>{row.contractor_name || "—"}</td>
                      <td style={styles.td}>WO-{row.work_order_id}</td>
                      <td style={styles.td}>{row.boq_summary || "—"}</td>
                      <td style={styles.td}>{row.remarks || "—"}</td>
                    </tr>)}
                    {!filteredTransactions.length && <tr><td colSpan="8" style={{ ...styles.td, textAlign: "center", color: "#667085" }}>No consumption entries match the selected filters.</td></tr>}
                  </tbody>
                </table>
              </div>
              <TablePagination page={consumptionPage} setPage={setConsumptionPage} total={filteredTransactions.length} />
            </section>
            <p style={{ ...styles.muted, margin: "14px 2px 0", lineHeight: 1.5 }}>
              Data limitation: the current backend records shared inventory quantity, work-order material allocations and daily consumption. It does not currently record purchase receipts, inter-site transfers, returns or verified physical stock counts. Those movements must be added before this dashboard can report a complete material chain of custody.
            </p>
          </>}
        </div>
      </div>
    </main>
  );
}
