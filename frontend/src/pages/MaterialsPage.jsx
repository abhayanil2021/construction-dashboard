
import { useEffect, useState } from "react";

import API_BASE from "../config/api";

function MaterialsPage() {
  const [materials, setMaterials] = useState([]);

  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [quantity, setQuantity] = useState("");

  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId] = useState(null);

  // ============================
  // LOAD MATERIALS
  // ============================

  const loadMaterials = async () => {
    try {
      const response = await fetch(`${API_BASE}/materials`);

      if (!response.ok) {
        throw new Error("Failed to load materials");
      }

      const data = await response.json();
      console.log("GET materials response:", data);

      if (!Array.isArray(data)) {
        throw new Error("Invalid materials response from backend");
      }

      setMaterials(data);
    } catch (error) {
      console.error("Error loading materials:", error);
      alert("Could not load materials. Please check the backend.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMaterials();
  }, []);

  // ============================
  // ADD / UPDATE MATERIAL
  // ============================

  const handleSubmit = async (e) => {
  e.preventDefault();

  if (!name.trim()) {
    alert("Please enter a material name");
    return;
  }

  try {
    setSubmitting(true);

    const url = editingId
      ? `${API_BASE}/materials/${editingId}`
      : `${API_BASE}/materials`;

    const method = editingId ? "PUT" : "POST";

    const response = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: name.trim(),
      }),
    });

    const data = await response.json().catch(() => ({}));

    console.log("POST/PUT response:", data);

    if (!response.ok) {
      const errorMessage = Array.isArray(data.detail)
        ? data.detail.map((err) => err.msg).join("\n")
        : data.detail || "Operation failed";

      alert(errorMessage);
      return;
    }

    cancelEdit();

    await loadMaterials();
  } catch (error) {
    console.error("Error saving material:", error);
    alert("Could not connect to backend");
  } finally {
    setSubmitting(false);
  }
};

  // ============================
  // START EDITING
  // ============================

  const handleEdit = (material) => {
    setEditingId(material.id);
    setName(material.name);

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // ============================
  // CANCEL EDIT
  // ============================

  const cancelEdit = () => {
    setEditingId(null);
    setName("");
    setUnit("");
    setQuantity("");
  };

  // ============================
  // DELETE MATERIAL
  // ============================

  const handleDelete = async (id) => {
  try {
    const response = await fetch(`${API_BASE}/materials/${id}`, {
      method: "DELETE",
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      alert(data.detail || "Failed to delete material");
      return;
    }

    if (editingId === id) {
      cancelEdit();
    }

    await loadMaterials();
    setDeleteId(null);

  } catch (error) {
    console.error("Error deleting material:", error);
    alert("Could not connect to backend");
  }
};

  // ============================
  // PAGE UI
  // ============================

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f1f5f9",
        padding: "30px",
        fontFamily: "Inter, sans-serif",
        boxSizing: "border-box",
      }}
    >
      {/* PAGE TITLE */}

      <h1
        style={{
          textAlign: "center",
          fontSize: "48px",
          marginBottom: "25px",
          color: "#020617",
        }}
      >
        Materials
      </h1>

      {/* ADD / EDIT FORM */}

      <form
        onSubmit={handleSubmit}
        style={{
          display: "flex",
          justifyContent: "center",
          gap: "8px",
          marginBottom: "40px",
          flexWrap: "wrap",
        }}
      >
        <input
          type="text"
          placeholder="Material name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          style={inputStyle}
        />

        <button
          type="submit"
          disabled={submitting}
          style={{
            padding: "10px 18px",
            fontSize: "16px",
            cursor: submitting ? "not-allowed" : "pointer",
            background: editingId ? "#2563eb" : "#f59e0b",
            color: "white",
            border: "none",
            borderRadius: "5px",
            opacity: submitting ? 0.7 : 1,
          }}
        >
          {submitting
            ? "Saving..."
            : editingId
              ? "Update Material"
              : "Add Material"}
        </button>

        {editingId !== null && (
          <button
            type="button"
            onClick={cancelEdit}
            style={{
              padding: "10px 18px",
              fontSize: "16px",
              cursor: "pointer",
              background: "#64748b",
              color: "white",
              border: "none",
              borderRadius: "5px",
            }}
          >
            Cancel
          </button>
        )}
      </form>

      {/* INVENTORY */}

      <h2
        style={{
          textAlign: "center",
          fontSize: "30px",
          marginBottom: "20px",
          color: "#020617",
        }}
      >
        Material Inventory
      </h2>

      {loading ? (
        <p style={{ textAlign: "center" }}>Loading materials...</p>
      ) : materials.length === 0 ? (
        <p style={{ textAlign: "center" }}>No materials found.</p>
      ) : (
        <div
          style={{
            width: "100%",
            overflowX: "auto",
            display: "flex",
            justifyContent: "center",
          }}
        >
          <table
            style={{
              borderCollapse: "collapse",
              minWidth: "400px",
              width: "100%",
              maxWidth: "1100px",
              background: "white",
              
            }}
            
          >
            <thead>
              <tr>
                <th style={headerStyle}>ID</th>
                <th style={headerStyle}>Material</th>
                <th style={headerStyle}>Actions</th>
              </tr>
            </thead>

            <tbody>
              
              {materials.map((material, index) => (
                <tr key={material.id}>
                  <td style={cellStyle}>{index + 1}</td>

                  <td style={cellStyle}>{material.name}</td>
                  <td style={cellStyle}>
  <button
  onClick={() => setDeleteId(material.id)}
  style={{
    padding: "8px 16px",
    background: "#dc2626",
    color: "white",
    border: "none",
    borderRadius: "6px",
    cursor: "pointer",
  }}
>
  Delete
</button>
</td>
    </tr>
  ))}
</tbody>
          </table>
        </div>
      )}
      {deleteId !== null && (
  <div
    style={{
      position: "fixed",
      inset: 0,
      background: "rgba(0, 0, 0, 0.45)",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      zIndex: 9999,
    }}
  >
    <div
      style={{
        background: "white",
        padding: "30px",
        borderRadius: "12px",
        width: "350px",
        maxWidth: "90%",
        boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
        textAlign: "center",
      }}
    >
      <h2 style={{ marginTop: 0, color: "#1e293b" }}>
        Delete Material?
      </h2>

      <p style={{ color: "#64748b", marginBottom: "25px" }}>
        Are you sure you want to delete this material?
      </p>

      <div
        style={{
          display: "flex",
          justifyContent: "center",
          gap: "12px",
        }}
      >
        <button
          onClick={() => setDeleteId(null)}
          style={{
            padding: "10px 20px",
            background: "#e2e8f0",
            color: "#1e293b",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
          }}
        >
          Cancel
        </button>

        <button
          onClick={() => handleDelete(deleteId)}
          style={{
            padding: "10px 20px",
            background: "#dc2626",
            color: "white",
            border: "none",
            borderRadius: "6px",
            cursor: "pointer",
          }}
        >
          Delete
        </button>
      </div>
    </div>
  </div>
)}
    </div>
  );
}

// ============================
// SHARED STYLES
// ============================

const inputStyle = {
  padding: "10px",
  width: "210px",
  fontSize: "16px",
  border: "1px solid #cbd5e1",
  borderRadius: "5px",
  boxSizing: "border-box",
};

const headerStyle = {
  border: "1px solid #cbd5e1",
  padding: "14px",
  fontSize: "18px",
  color: "#1e3a5f",
  background: "#f8fafc",
  textAlign: "left",
};

const cellStyle = {
  border: "1px solid #cbd5e1",
  padding: "14px",
  fontSize: "17px",
  color: "#1e3a5f",
};

export default MaterialsPage;
