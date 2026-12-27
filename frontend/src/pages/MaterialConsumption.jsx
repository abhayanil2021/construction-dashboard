import React, {
  useEffect,
  useState,
} from "react";

import {
  useNavigate,
  useParams,
} from "react-router-dom";
import API_BASE from "../config/api";

// Read JSON safely, including error responses that aren't valid JSON.
async function readApiResponse(response) {
  const body = await response.text();
  if (!body) return {};
  try {
    return JSON.parse(body);
  } catch {
    return { detail: body };
  }
}

// Accept a direct array or a commonly used API response wrapper.
function responseArray(payload, keys = []) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];
  for (const key of keys) {
    if (Array.isArray(payload[key])) return payload[key];
  }
  return [];
}

export default function MaterialConsumption() {
  const navigate = useNavigate();

  const { workOrderId } = useParams();

  const [workOrder, setWorkOrder] = useState(null);

  const [allocatedMaterials, setAllocatedMaterials] =
    useState([]);

  const [consumption, setConsumption] =
    useState({});

  const getTodayLocalDate = () => {
    const today = new Date();

    const year = today.getFullYear();

    const month = String(
      today.getMonth() + 1
    ).padStart(2, "0");

    const day = String(
      today.getDate()
    ).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const [entryDate, setEntryDate] =
    useState(getTodayLocalDate());

  const [history, setHistory] =
    useState([]);
  const [loadError, setLoadError] = useState("");
const [selectedHistoryIds, setSelectedHistoryIds] =
  useState([]);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  useEffect(() => {
    if (!workOrderId) {
      return;
    }

    loadPage();
  }, [workOrderId]);

  const loadPage = async () => {
    setLoading(true);
    setLoadError("");

    try {

      const workOrderResponse =
        await fetch(
          `${API_BASE}/generated-work-order/${workOrderId}`
        );

      if (!workOrderResponse.ok) {
        throw new Error(
          "Could not load generated work order."
        );
      }

      const workOrderData =
        await readApiResponse(workOrderResponse);

      setWorkOrder(
        workOrderData.header || {}
      );

      const materialsResponse =
        await fetch(
          `${API_BASE}/generated-work-order/${workOrderId}/materials`
        );

      if (!materialsResponse.ok) {
        throw new Error(
          "Could not load allocated materials."
        );
      }

      const materialsData =
        await readApiResponse(materialsResponse);

      const materialList = responseArray(materialsData, [
        "materials",
        "items",
        "records",
        "allocated_materials",
      ]);

      setAllocatedMaterials(
        materialList
      );

      const historyResponse =
        await fetch(
          `${API_BASE}/material-consumption/${workOrderId}`
        );

      const historyData =
        await readApiResponse(historyResponse);

      if (!historyResponse.ok) {
        throw new Error(
          historyData.detail ||
          `Could not load consumption history (HTTP ${historyResponse.status}).`
        );
      }

      const historyList = responseArray(historyData, [
        "history",
        "consumption",
        "entries",
        "records",
        "items",
        "data",
      ]);

      setHistory(historyList);
      setSelectedHistoryIds([]);
    } catch (error) {
      console.error(
        "Material Consumption Load Error:",
        error
      );

      setLoadError(
        error.message ||
        "Could not load material consumption."
      );
    } finally {
      setLoading(false);
    }
  };

  const getMaterialName = (material) => {
    return (
      material.material_name ||
      material.material ||
      material.name ||
      "Material"
    );
  };

const formatConsumptionDateTime = (createdAt) => {
    if (!createdAt) {
        return "-";
    }

    try {
        const normalized = String(createdAt).replace(" ", "T");
        const hasTimezone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
        const utcDate = new Date(
            hasTimezone ? normalized : `${normalized}Z`
        );

        if (isNaN(utcDate.getTime())) {
            return createdAt;
        }

        return utcDate.toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true,
        });
    } catch (error) {
        console.error(
            "Date formatting error:",
            error
        );

        return createdAt;
    }
};

  const getMaterialId = (material) => {
    return Number(
      material.material_id ??
      material.id
    );
  };

  const getMaterialUnit = (material) => {
    return (
      material.unit ||
      ""
    );
  };

  const getAllocatedQuantity = (material) => {
    return Number(
      material.quantity ??
      material.qty ??
      0
    );
  };

  const getPreviouslyConsumed = (
    materialId
  ) => {
    return history
      .filter(
        (entry) =>
          Number(
            entry.material_id
          ) === Number(materialId)
      )
      .reduce(
        (total, entry) =>
          total +
          Number(
            entry.material_consumed_qty ??
            entry.consumed_quantity ??
            entry.consumed_qty ??
            0
          ),
        0
      );
  };

  const getCurrentRemaining = (
    material
  ) => {
    const allocated =
      getAllocatedQuantity(
        material
      );

    const previouslyConsumed =
      getPreviouslyConsumed(
        getMaterialId(material)
      );

    return Math.max(
      0,
      allocated - previouslyConsumed
    );
  };

  const getPreviewRemaining = (
    material
  ) => {
    const remainingBeforeEntry =
      getCurrentRemaining(
        material
      );

    const materialId =
      getMaterialId(material);

    const entered =
      Number(
        consumption[materialId] || 0
      );

    return Math.max(
      0,
      remainingBeforeEntry - entered
    );
  };

  const updateConsumption = (
    materialId,
    value
  ) => {
    setConsumption(
      (previous) => ({
        ...previous,
        [materialId]: value,
      })
    );
  };

  const saveEntry = async () => {
    if (!entryDate) {
      alert(
        "Please select a date."
      );
      return;
    }

    const materials =
      allocatedMaterials
        .map((material) => {
          const materialId =
            getMaterialId(material);

          const consumedQty =
            Number(
              consumption[materialId] || 0
            );

          return {
            material_id: materialId,
            consumed_qty: consumedQty,
          };
        })
        .filter(
          (material) =>
            material.consumed_qty > 0
        );

    if (materials.length === 0) {
      alert(
        "No material consumption entered."
      );
      return;
    }

for (const material of materials) {
  const allocatedMaterial = allocatedMaterials.find(
    (item) =>
      getMaterialId(item) === Number(material.material_id)
  );

  if (!allocatedMaterial) {
    alert("One of the selected materials is no longer allocated.");
    return;
  }

  const remaining = getCurrentRemaining(allocatedMaterial);

  if (material.consumed_qty > remaining + 1e-9) {
    alert(
      `Cannot consume ${material.consumed_qty} ${getMaterialUnit(allocatedMaterial)} of ${getMaterialName(allocatedMaterial)}. Only ${remaining} remains.`
    );
    return;
  }
}

    setSaving(true);

    try {
      const response =
        await fetch(
          `${API_BASE}/material-consumption`,
          {
            method: "POST",

            headers: {
              "Content-Type":
                "application/json",
            },

            body: JSON.stringify({
              work_order_id:
                Number(workOrderId),

              entry_date:
                entryDate,

              materials,
            }),
          }
        );

      const data =
        await readApiResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail ||
          "Failed to save material consumption."
        );
      }

      alert(
        data.message ||
        "Material consumption saved."
      );

      setConsumption({});

      await loadPage();

    } catch (error) {
      console.error(
        "Save Material Consumption Error:",
        error
      );

      alert(
        error.message ||
        "Failed to save material consumption."
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteEntry = async (
    entryId
  ) => {
    const confirmed =
      window.confirm(
        "Delete this material consumption entry?"
      );

    if (!confirmed) {
      return;
    }

    try {
      const response =
        await fetch(
          `${API_BASE}/material-consumption/${entryId}`,
          {
            method: "DELETE",
          }
        );

      const data =
        await readApiResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail ||
          "Failed to delete entry."
        );
      }

      alert(
        data.message ||
        "Entry deleted."
      );

      await loadPage();

    } catch (error) {
      console.error(
        "Delete Material Consumption Error:",
        error
      );

      alert(
        error.message ||
        "Failed to delete entry."
      );
    }
  };
  const toggleHistorySelection = (entryId) => {
  setSelectedHistoryIds((previous) => {
    if (previous.includes(entryId)) {
      return previous.filter(
        (id) => id !== entryId
      );
    }

    return [
      ...previous,
      entryId,
    ];
  });
};

const deleteSelectedEntries = async () => {
  if (selectedHistoryIds.length === 0) {
    alert("Please select at least one entry.");
    return;
  }

  const confirmed = window.confirm(
    `Delete ${selectedHistoryIds.length} selected material consumption ${
      selectedHistoryIds.length === 1
        ? "entry"
        : "entries"
    }?`
  );

  if (!confirmed) {
    return;
  }

  try {
    for (const entryId of selectedHistoryIds) {
      const response = await fetch(
        `${API_BASE}/material-consumption/${entryId}`,
        {
          method: "DELETE",
        }
      );

      const data = await readApiResponse(response);

      if (!response.ok) {
        throw new Error(
          data.detail ||
          "Failed to delete selected entries."
        );
      }
    }

    setSelectedHistoryIds([]);

    await loadPage();

  } catch (error) {
    console.error(
      "Delete Selected Material Consumption Error:",
      error
    );

    alert(
      error.message ||
      "Failed to delete selected entries."
    );
  }
};

const deleteAllEntries = async () => {
  if (history.length === 0) {
    alert(
      "There are no material consumption records to delete."
    );
    return;
  }

  const confirmed = window.confirm(
    "Delete ALL material consumption records for this work order?"
  );

  if (!confirmed) {
    return;
  }

  try {
    const response = await fetch(
      `${API_BASE}/material-consumption/all/${workOrderId}`,
      {
        method: "DELETE",
      }
    );

    const data = await readApiResponse(response);

    if (!response.ok) {
      throw new Error(
        data.detail ||
        "Failed to delete all entries."
      );
    }

    setSelectedHistoryIds([]);

    await loadPage();

    alert(
      data.message ||
      "All material consumption records deleted."
    );

  } catch (error) {
    console.error(
      "Delete All Material Consumption Error:",
      error
    );

    alert(
      error.message ||
      "Failed to delete all entries."
    );
  }
};

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily:
            "Inter, Arial, sans-serif",
        }}
      >
        Loading material consumption...
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        background: "#f1f5f9",
        padding: "30px",
        fontFamily:
          "Inter, Arial, sans-serif",
      }}
    >

      <button
        onClick={() =>
          navigate(-1)
        }
        style={{
          padding: "10px 18px",
          border:
            "1px solid #cbd5e1",
          borderRadius: "8px",
          background: "#ffffff",
          cursor: "pointer",
          marginBottom: "25px",
        }}
      >
        ← Back
      </button>

      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          padding: "25px",
          marginBottom: "25px",
          border:
            "1px solid #e2e8f0",
        }}
      >
        <h1
          style={{
            marginTop: 0,
            color: "#0f172a",
          }}
        >
          Material Consumption
        </h1>

        {workOrder && (
          <>
            <p>
              <strong>
                Work Order:
              </strong>{" "}
              {workOrder.work_order_number ||
                workOrderId}
            </p>

            <p>
              <strong>
                Contractor:
              </strong>{" "}
              {workOrder.contractor ||
                workOrder.contractor_name ||
                "-"}
            </p>
          </>
        )}
      </div>

      {loadError && (
        <div
          style={{
            background: "#fee2e2",
            color: "#991b1b",
            padding: "15px",
            borderRadius: "8px",
            marginBottom: "20px",
          }}
        >
          <strong>Could not load this page:</strong> {loadError}
          <button
            type="button"
            onClick={loadPage}
            style={{ marginLeft: "12px", padding: "7px 12px", cursor: "pointer" }}
          >
            Retry
          </button>
        </div>
      )}

      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          padding: "25px",
          marginBottom: "25px",
          border:
            "1px solid #e2e8f0",
        }}
      >
        <h2
          style={{
            marginTop: 0,
            color: "#0f172a",
          }}
        >
          New Material Consumption Entry
        </h2>

        <div
          style={{
            marginBottom: "25px",
          }}
        >
          <label
            style={{
              display: "block",
              fontWeight: 600,
              marginBottom: "8px",
              color: "#334155",
            }}
          >
            Date
          </label>

          <input
            type="date"
            value={entryDate}
            onChange={(e) =>
              setEntryDate(
                e.target.value
              )
            }
            style={{
              padding: "11px",
              border:
                "1px solid #cbd5e1",
              borderRadius: "8px",
              fontSize: "15px",
              background: "#ffffff",
              color: "#111827",
              colorScheme: "light",
            }}
          />
        </div>

        {allocatedMaterials.length === 0 ? (
          <p
            style={{
              color: "#64748b",
            }}
          >
            No materials have been
            allocated to this work order.
          </p>
        ) : (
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
                <tr
                  style={{
                    background:
                      "#f1f5f9",
                  }}
                >
                  <th
                    style={{
                      padding: "13px",
                      border:
                        "1px solid #cbd5e1",
                      textAlign: "left",
                    }}
                  >
                    Material
                  </th>
                  <th
                    style={{
                      padding: "13px",
                      border:
                        "1px solid #cbd5e1",
                      textAlign: "left",
                    }}
                  >
                    Consumed
                  </th>

                  <th
                    style={{
                      padding: "13px",
                      border:
                        "1px solid #cbd5e1",
                      textAlign: "left",
                    }}
                  >
                    Remaining
                  </th>
                </tr>
              </thead>

              <tbody>
                {allocatedMaterials.map(
                  (material, index) => {
                    const materialId =
                      getMaterialId(
                        material
                      );

                    const name =
                      getMaterialName(
                        material
                      );

                    const unit =
                      getMaterialUnit(
                        material
                      );

                    const allocated =
                      getAllocatedQuantity(
                        material
                      );

                    const remainingBefore =
                      getCurrentRemaining(
                        material
                      );

                    const entered =
                      Number(
                        consumption[
                          materialId
                        ] || 0
                      );

                    const remainingAfter =
                      getPreviewRemaining(
                        material
                      );

                    return (
                      <tr
                        key={
                          materialId ||
                          index
                        }
                      >

                        <td
                          style={{
                            padding: "13px",
                            border:
                              "1px solid #cbd5e1",
                            fontWeight: 600,
                          }}
                        >
                          {name}
                        </td>

                        <td
                          style={{
                            padding: "13px",
                            border:
                              "1px solid #cbd5e1",
                          }}
                        >
                          <input
                            type="number"
                            min="0"
                            max={
                              remainingBefore
                            }
                            step="any"
                            value={
                              consumption[
                                materialId
                              ] || ""
                            }
                            onChange={(e) =>
                              updateConsumption(
                                materialId,
                                e.target.value
                              )
                            }
                            placeholder="Enter quantity"
                            style={{
                              width: "160px",
                              padding:
                                "10px",
                              border:
                                "1px solid #cbd5e1",
                              borderRadius:
                                "7px",
                              boxSizing:
                                "border-box",
                              background: "#ffffff",
                              color: "#111827",
                              colorScheme: "light",
                            }}
                          />

                          <span
                            style={{
                              marginLeft:
                                "8px",
                              color:
                                "#64748b",
                            }}
                          >
                            {unit}
                          </span>
                        </td>

                        <td
                          style={{
                            padding: "13px",
                            border:
                              "1px solid #cbd5e1",
                            fontWeight: 600,
                          }}
                        >
                          {remainingAfter}{" "}
                          {unit}
                        </td>

                      </tr>
                    );
                  }
                )}
              </tbody>
            </table>
          </div>
        )}

        {allocatedMaterials.length >
          0 && (
          <button
            onClick={saveEntry}
            disabled={saving}
            style={{
              marginTop: "25px",
              padding:
                "12px 30px",
              background:
                saving
                  ? "#94a3b8"
                  : "#16a34a",
              color: "#ffffff",
              border: "none",
              borderRadius: "8px",
              cursor:
                saving
                  ? "not-allowed"
                  : "pointer",
              fontWeight: 600,
            }}
          >
            {saving
              ? "Saving..."
              : "Save Entry"}
          </button>
        )}
      </div>

      <div
        style={{
          background: "#ffffff",
          borderRadius: "12px",
          padding: "25px",
          border:
            "1px solid #e2e8f0",
        }}
      >
        <h2
          style={{
            marginTop: 0,
            color: "#0f172a",
          }}
        >
          Material Consumption History
        </h2>
        <div
  style={{
    display: "flex",
    gap: "10px",
    marginBottom: "15px",
  }}
>
  <button
    onClick={deleteSelectedEntries}
    disabled={
      selectedHistoryIds.length === 0
    }
    style={{
      background:
        selectedHistoryIds.length === 0
          ? "#94a3b8"
          : "#dc3545",
      color: "#ffffff",
      border: "none",
      padding: "9px 15px",
      borderRadius: "6px",
      cursor:
        selectedHistoryIds.length === 0
          ? "not-allowed"
          : "pointer",
      fontWeight: 600,
    }}
  >
    Delete Selected
  </button>

  <button
    onClick={deleteAllEntries}
    disabled={history.length === 0}
    style={{
      background:
        history.length === 0
          ? "#94a3b8"
          : "#991b1b",
      color: "#ffffff",
      border: "none",
      padding: "9px 15px",
      borderRadius: "6px",
      cursor:
        history.length === 0
          ? "not-allowed"
          : "pointer",
      fontWeight: 600,
    }}
  >
    Delete All
  </button>
</div>

        {history.length === 0 ? (
          <p
            style={{
              textAlign: "center",
              color: "#64748b",
              padding: "30px",
            }}
          >
            No material consumption
            records found.
          </p>
        ) : (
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
  <tr
    style={{
      background: "#f1f5f9",
    }}
  >
    <th
      style={{
        padding: "12px",
        border: "1px solid #cbd5e1",
        width: "60px",
        textAlign: "center",
      }}
    >
      <input
        type="checkbox"
        checked={
          history.length > 0 &&
          selectedHistoryIds.length === history.length
        }
        onChange={(e) => {
          if (e.target.checked) {
            setSelectedHistoryIds(
              history.map((entry) => entry.id)
            );
          } else {
            setSelectedHistoryIds([]);
          }
        }}
      />
    </th>

    <th
      style={{
        padding: "12px",
        border: "1px solid #cbd5e1",
        textAlign: "left",
      }}
    >
      Date 
    </th>

                  <th
                    style={{
                      padding: "12px",
                      border:
                        "1px solid #cbd5e1",
                      textAlign: "left",
                    }}
                  >
                    Material
                  </th>

                  <th
                    style={{
                      padding: "12px",
                      border:
                        "1px solid #cbd5e1",
                      textAlign: "left",
                    }}
                  >
                    Consumed Quantity
                  </th>

                  <th
                    style={{
                      padding: "12px",
                      border:
                        "1px solid #cbd5e1",
                    }}
                  >
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody>
                {history
                  .slice()
                  .reverse()
                  .map((entry) => {
                    const consumed =
                      Number(
                        entry.material_consumed_qty ??
                        entry.consumed_quantity ??
                        entry.consumed_qty ??
                        0
                      );

                  return (
  <tr
    key={entry.id}
  >
    <td
      style={{
        padding: "12px",
        border: "1px solid #cbd5e1",
        textAlign: "center",
      }}
    >
      <input
        type="checkbox"
        checked={selectedHistoryIds.includes(entry.id)}
        onChange={() =>
          toggleHistorySelection(entry.id)
        }
      />
    </td>

   <td
  style={{
    padding: "12px",
    border:
      "1px solid #cbd5e1",
  }}
>
  {formatConsumptionDateTime(
    entry.created_at || entry.createdAt || entry.entry_date || entry.date
  )}
</td>

                        <td
                          style={{
                            padding: "12px",
                            border:
                              "1px solid #cbd5e1",
                            fontWeight: 600,
                          }}
                        >
                          {entry.material_name ||
                            entry.material ||
                            entry.name ||
                            "-"}
                        </td>

                        <td
                          style={{
                            padding: "12px",
                            border:
                              "1px solid #cbd5e1",
                          }}
                        >
                          {consumed}{" "}
{entry.unit || ""}
                                                  </td>

                        <td
                          style={{
                            padding: "12px",
                            border:
                              "1px solid #cbd5e1",
                          }}
                        >
                          <button
                            onClick={() =>
                              deleteEntry(
                                entry.id
                              )
                            }
                            style={{
                              background:
                                "#dc3545",
                              color:
                                "#ffffff",
                              border:
                                "none",
                              padding:
                                "7px 12px",
                              borderRadius:
                                "5px",
                              cursor:
                                "pointer",
                            }}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
