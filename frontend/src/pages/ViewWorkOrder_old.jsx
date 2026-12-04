import React, { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import "../styles/Dashboard.css";

/**
 * ViewWorkOrder
 *
 * Displays:
 * - Work Order Information
 * - Work Order Items
 * - Allocated Materials
 * - Material Consumption button
 * - Running Bills button
 *
 * Material Consumption opens in a NEW TAB and receives:
 * projectId + workOrderId
 */



function StatusPill({ status }) {
  const cls = STATUS_STYLES[status] || "status-pill--open";

  return (
    <span className={`status-pill ${cls}`}>
      {status || "-"}
    </span>
  );
}

export default function ViewWorkOrder() {

  const { projectId, workOrderId } = useParams();

  const navigate = useNavigate();

  const [workOrder, setWorkOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [materials, setMaterials] = useState([]);

  const [loading, setLoading] = useState(true);

  /*
   * ==============================
   * LOAD WORK ORDER
   * ==============================
   */

  useEffect(() => {

    if (!workOrderId) {
      return;
    }

    const loadData = async () => {

      try {

        setLoading(true);

        /*
         * ==============================
         * LOAD GENERATED WORK ORDER
         * ==============================
         */

        const workOrderRes = await fetch(
          `http://127.0.0.1:8000/generated-work-order/${workOrderId}`
        );

        if (!workOrderRes.ok) {
          throw new Error(
            "Failed to load work order"
          );
        }

        const workOrderData =
          await workOrderRes.json();

        setWorkOrder(workOrderData.header || {});
        setItems(workOrderData.items || []);

        /*
         * ==============================
         * LOAD ALLOCATED MATERIALS
         * ==============================
         */

        const materialsRes = await fetch(
          `http://127.0.0.1:8000/generated-work-order/${workOrderId}/materials`
        );

        if (materialsRes.ok) {

          const materialsData =
            await materialsRes.json();

          setMaterials(
            Array.isArray(materialsData)
              ? materialsData
              : []
          );

        } else {

          /*
           * If there are no allocated materials,
           * don't break the entire Work Order page.
           */

          setMaterials([]);

        }

      } catch (error) {

        console.error(
          "Error loading work order:",
          error
        );

        alert(
          "Could not load work order details."
        );

      } finally {

        setLoading(false);

      }

    };

    loadData();

  }, [workOrderId]);


  /*
   * ==============================
   * FORMAT CURRENCY
   * ==============================
   */

  const formatCurrency = (value) => {

    if (
      value === undefined ||
      value === null ||
      value === ""
    ) {
      return "-";
    }

    return new Intl.NumberFormat(
      "en-IN",
      {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }
    ).format(value);

  };


  /*
   * ==============================
   * OPEN MATERIAL CONSUMPTION
   * ==============================
   *
   * Opens Material Consumption
   * in a completely NEW TAB.
   *
   * It passes:
   * - projectId
   * - workOrderId
   */

  const openMaterialConsumption = () => {

    const url =
      `/material-consumption/${projectId}/${workOrderId}`;

    window.open(
      url,
      "_blank",
      "noopener,noreferrer"
    );

  };


  /*
   * ==============================
   * LOADING
   * ==============================
   */

  if (loading) {

    return (
      <div className="dashboard-page">

        <div className="dashboard-topbar">

          <div className="dashboard-topbar__logo">
            🏗️
          </div>

          <div className="dashboard-topbar__titles">

            <span className="dashboard-topbar__title">
              Srusti Engineers
            </span>

            <span className="dashboard-topbar__subtitle">
              DAILY PROGRESS DASHBOARD
            </span>

          </div>

        </div>

        <div className="dashboard-body">

          <div className="card">

            <div className="table-empty">
              Loading work order…
            </div>

          </div>

        </div>

      </div>
    );

  }


  /*
   * ==============================
   * MAIN PAGE
   * ==============================
   */

  return (

    <div className="dashboard-page">

      {/* ========================================= */}
      {/* TOP BAR */}
      {/* ========================================= */}

      <div className="dashboard-topbar">

        <div className="dashboard-topbar__logo">

          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
          >

            <path
              d="M3 11L12 4l9 7"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            <path
              d="M5 10v9a1 1 0 001 1h12a1 1 0 001-1v-9"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

          </svg>

        </div>


        <div className="dashboard-topbar__titles">

          <span className="dashboard-topbar__title">
            Srusti Engineers
          </span>

          <span className="dashboard-topbar__subtitle">
            DAILY PROGRESS DASHBOARD
          </span>

        </div>

      </div>


      {/* ========================================= */}
      {/* PAGE HEADER */}
      {/* ========================================= */}

      <div className="dashboard-header">

        <div className="breadcrumb">

          <Link to="/">
            Home
          </Link>

          <span className="breadcrumb-sep">
            ›
          </span>

          <Link to="/projects">
            Projects
          </Link>

          <span className="breadcrumb-sep">
            ›
          </span>

          <Link
            to={`/work-orders/${projectId}`}
          >
            Work Orders
          </Link>

          <span className="breadcrumb-sep">
            ›
          </span>

          <span className="breadcrumb-current">
            View
          </span>

        </div>


        <h1 className="page-title">
          Work Order Details
        </h1>


        <p className="page-subtitle">

          {workOrder?.work_order_number ||
            workOrderId}

        </p>

      </div>


      {/* ========================================= */}
      {/* BODY */}
      {/* ========================================= */}

      <div className="dashboard-body">


        {/* ========================================= */}
        {/* BACK BUTTON */}
        {/* ========================================= */}

        <div className="page-actions">

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              navigate(
                `/work-orders/${projectId}`
              )
            }
          >

            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
            >

              <path
                d="M19 12H5M12 19l-7-7 7-7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

            </svg>

            Back

          </button>

        </div>


        {workOrder && (

          <>


            {/* ========================================= */}
            {/* WORK ORDER INFORMATION */}
            {/* ========================================= */}

            <div className="card">

              <div className="card-header">

                <span className="card-header-icon">

                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                  >

                    <rect
                      x="3"
                      y="4"
                      width="18"
                      height="16"
                      rx="2"
                      stroke="currentColor"
                      strokeWidth="2"
                    />

                    <path
                      d="M3 9h18"
                      stroke="currentColor"
                      strokeWidth="2"
                    />

                  </svg>

                </span>

                Work Order Information

              </div>


              <div className="info-grid">

              

                <div className="info-item">

                  <span className="info-item__label">
                    Work Order No
                  </span>

                  <span className="info-item__value">
                    {workOrder.work_order_number || "-"}
                  </span>

                </div>


                <div className="info-item">

                  <span className="info-item__label">
                    Contractor
                  </span>

                  <span className="info-item__value">
                    {workOrder.contractor || "-"}
                  </span>

                </div>


                <div className="info-item">

                  <span className="info-item__label">
                    Phone
                  </span>

                  <span className="info-item__value">
                    {workOrder.phone || "-"}
                  </span>

                </div>


                <div className="info-item">

                  <span className="info-item__label">
                    Status
                  </span>

                  <span className="info-item__value">

                    <StatusPill
                      status={workOrder.status}
                    />

                  </span>

                </div>


                <div className="info-item">

                  <span className="info-item__label">
                    Date
                  </span>

                  <span className="info-item__value">
                    {workOrder.work_order_date || "-"}
                  </span>

                </div>


                <div className="info-item">

                  <span className="info-item__label">
                    Total Amount
                  </span>

                  <span className="info-item__value">

                    {formatCurrency(
                      workOrder.total_amount
                    )}

                  </span>

                </div>

              </div>

            </div>


            {/* ========================================= */}
            {/* ACTION BUTTONS */}
            {/* ========================================= */}

            <div
              style={{
                display: "flex",
                gap: "12px",
                flexWrap: "wrap",
                marginTop: "20px",
                marginBottom: "20px",
              }}
            >

              {/* MATERIAL CONSUMPTION */}

              <button
                type="button"
                className="btn btn-primary"
                onClick={
                  openMaterialConsumption
                }
                style={{
                  background: "#f59e0b",
                  border: "none",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >

                <span>
                  📦
                </span>

                Material Consumption

                <span
                  style={{
                    fontSize: "12px",
                    opacity: 0.8,
                  }}
                >
                  ↗
                </span>

              </button>


              {/* RUNNING BILLS */}

              <button
                type="button"
                className="btn btn-primary"
                onClick={() =>
                  navigate(
                    `/running-bills/${workOrder.project_id || projectId}/${workOrder.id}`
                  )
                }
              >

                Running Bills

              </button>

            </div>


            {/* ========================================= */}
            {/* WORK ORDER ITEMS */}
            {/* ========================================= */}

            <div className="card">

              <div className="card-header">

                <span className="card-header-icon">

                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                  >

                    <path
                      d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />

                  </svg>

                </span>

                Work Order Items

              </div>


              <div className="table-container">

                <table className="data-table">

                  <thead>

                    <tr>

                      <th>
                        SI
                      </th>

                      <th>
                        Task Name
                      </th>

                      <th>
                        Qty
                      </th>

                      <th>
                        Unit
                      </th>

                      <th>
                        Rate
                      </th>

                      <th>
                        Taxable Amount
                      </th>

                      <th>
                        Total Amount
                      </th>

                    </tr>

                  </thead>


                  <tbody>

                    {items.length === 0 && (

                      <tr>

                        <td
                          colSpan={7}
                          className="table-empty"
                        >
                          No items on this work order.
                        </td>

                      </tr>

                    )}


                    {items.map((item, index) => (

                      <tr
                        key={
                          item.id ||
                          item.sl_no ||
                          index
                        }
                      >

                        <td>
                          {item.sl_no || index + 1}
                        </td>

                        <td className="cell-strong">

                          {item.task_name ||
                            item.description ||
                            "-"}

                        </td>

                        <td>
                          {item.qty ??
                            item.quantity ??
                            "-"}
                        </td>

                        <td>
                          {item.unit || "-"}
                        </td>

                        <td>

                          {formatCurrency(
                            item.rate ??
                            item.boq_rate
                          )}

                        </td>

                        <td>

                          {formatCurrency(
                            item.taxable_amount
                          )}

                        </td>

                        <td>

                          {formatCurrency(
                            item.total_amount
                          )}

                        </td>

                      </tr>

                    ))}

                  </tbody>

                </table>

              </div>

            </div>


            {/* ========================================= */}
            {/* ALLOCATED MATERIALS */}
            {/* ========================================= */}

            <div className="card">

              <div className="card-header">

                <span className="card-header-icon">
                  📦
                </span>

                Materials Allocated

              </div>


              <div className="table-container">

                <table className="data-table">

                  <thead>

                    <tr>

                      <th>
                        Material
                      </th>

                      <th>
                        Unit
                      </th>

                      <th>
                        Allocated Quantity
                      </th>

                    </tr>

                  </thead>


                  <tbody>

                    {materials.length === 0 ? (

                      <tr>

                        <td
                          colSpan={3}
                          className="table-empty"
                        >

                          No materials allocated.

                        </td>

                      </tr>

                    ) : (

                      materials.map(
                        (material, index) => (

                          <tr
                            key={
                              material.id ||
                              index
                            }
                          >

                            <td className="cell-strong">

                              {material.material ||
                                material.material_name ||
                                "-"}

                            </td>

                            <td>

                              {material.unit ||
                                "-"}

                            </td>

                            <td>

                              {material.quantity ??
                                material.allocated_quantity ??
                                0}

                            </td>

                          </tr>

                        )
                      )

                    )}

                  </tbody>

                </table>

              </div>

            </div>


            {/* ========================================= */}
            {/* MATERIAL CONSUMPTION INFO */}
            {/* ========================================= */}

            <div
              className="card"
              style={{
                marginTop: "20px",
              }}
            >

              <div className="card-header">

                <span className="card-header-icon">
                  📊
                </span>

                Material Consumption

              </div>


              <div
                style={{
                  padding: "25px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "20px",
                  flexWrap: "wrap",
                }}
              >

                <div>

                  <h3
                    style={{
                      margin: "0 0 8px 0",
                    }}
                  >
                    Daily Material Consumption
                  </h3>

                  <p
                    style={{
                      margin: 0,
                      color: "#64748b",
                    }}
                  >
                    Record daily work progress and
                    material consumption for this
                    work order.
                  </p>

                </div>


                <button
                  type="button"
                  onClick={
                    openMaterialConsumption
                  }
                  style={{
                    background: "#f59e0b",
                    color: "white",
                    border: "none",
                    borderRadius: "8px",
                    padding:
                      "13px 22px",
                    cursor: "pointer",
                    fontWeight: 600,
                    fontSize: "15px",
                    whiteSpace: "nowrap",
                  }}
                >

                  Open Material Consumption ↗

                </button>

              </div>

            </div>


          </>

        )}

      </div>

    </div>

  );

}