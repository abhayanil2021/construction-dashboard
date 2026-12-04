import { useEffect, useState } from "react";

import {
    useNavigate,
    useParams,
    useLocation
} from "react-router-dom";

export default function CreateWorkOrder() {

    const navigate = useNavigate();
    const { projectId } = useParams();
    const location = useLocation();

const assignedItems =
    location.state?.selectedItems || [];
    const [columns, setColumns] = useState([]);
    const [boqRows, setBoqRows] = useState([]);
      useEffect(() => {

        fetch(`http://127.0.0.1:8000/boq-sheet/${projectId}/BOQ`)
            .then(res => res.json())
            .then(data => {

                setColumns(data.columns);
                setBoqRows(data.rows);

            })
            .catch(console.error);

    }, [projectId]);


    return (

        <div style={{ padding: "40px" }}>

            <button
                onClick={() => navigate(-1)}
            >
                ← Back
            </button>

            <h1>Create Work Order</h1>

            <p>
                Project : <strong>{projectId}</strong>
            </p>

            <hr />

            <h3>Work Order Information</h3>

            <div style={{ marginTop: "20px" }}>

                <label>Contractor</label>

                <br />

                <input
                    type="text"
                    placeholder="Enter contractor name"
                    style={{
                        width: "350px",
                        padding: "10px",
                        marginTop: "5px",
                        marginBottom: "20px"
                    }}
                />

                <br />

                <label>Work Order Number</label>

                <br />

                <input
                    type="text"
                    placeholder="WO-001"
                    style={{
                        width: "350px",
                        padding: "10px",
                        marginTop: "5px",
                        marginBottom: "20px"
                    }}
                />

                <br />

                <label>Date</label>

                <br />

                <input
                    type="date"
                    style={{
                        width: "350px",
                        padding: "10px",
                        marginTop: "5px",
                        marginBottom: "20px"
                    }}
                />

                <br />

                <label>Remarks</label>

                <br />

                <textarea
                    rows="4"
                    style={{
                        width: "350px",
                        padding: "10px",
                        marginTop: "5px"
                    }}
                />
                <br />
                <h3
    style={{
        marginTop: "40px"
    }}
>
    Assigned BOQ Items
</h3>

{assignedItems.length === 0 ? (

    <p>No BOQ Items Selected</p>

) : (

    <table
        style={{
            width: "100%",
            borderCollapse: "collapse",
            marginTop: "20px"
        }}
    >

        <thead>

            <tr>

                <th>Sl.No.</th>

                <th>Description</th>

                <th>BOQ Qty</th>

                <th>Assigned Qty</th>

            </tr>

        </thead>

        <tbody>

            {assignedItems.map((item) => (

                <tr key={item.id}>

                    <td>
                        {item.row["Sl.No."]}
                    </td>

                    <td>
                        {item.row["Descriptions"]}
                    </td>

                    <td>
                        {item.row["Qty"]}
                    </td>

                    <td>
                        {item.assignQty}
                    </td>

                </tr>

            ))}

        </tbody>

    </table>

)}

<button
  onClick={() =>
    navigate(`/work-orders/${projectId}/assign-boq`)
  }
  style={{
    marginTop: "20px",
    padding: "12px 24px",
    background: "#2563eb",
    color: "white",
    border: "none",
    borderRadius: "8px",
    cursor: "pointer",
    fontSize: "16px",
    fontWeight: "600"
  }}
>
  + Assign BOQ Items
</button>
                <hr style={{ marginTop: "40px" }} />

            </div>

        </div>

    );

}