import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";


export default function UploadWorkOrder() {

    console.log("UploadWorkOrder component loaded");
    const navigate = useNavigate();
    const { projectId } = useParams();

    const [file, setFile] = useState(null);

   const uploadWorkOrder = async () => {
    console.log("Upload button clicked");

    if (!file) {
        alert("Please select a Work Order PDF");
        return;
    }

    console.log("Uploading:", file.name);

    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(
        `http://127.0.0.1:8000/upload-work-order/${projectId}`,
        {
            method: "POST",
            body: formData,
        }
    );

    console.log("Status:", response.status);

    const data = await response.json();
    console.log(data);

    alert(data.message);

    navigate(`/work-orders/${projectId}`);
};
    return (

        <div
            style={{
                padding: "40px"
            }}
        >

            <button
                onClick={() => navigate(-1)}
                style={{
                    marginBottom: "20px"
                }}
            >
                ← Back
            </button>

            <h1>Upload Work Order</h1>

            <p>
                Project :
                <strong> {projectId}</strong>
            </p>

            <hr />

            <input
                type="file"
                accept=".pdf"
                onChange={(e) =>
                    setFile(e.target.files[0])
                }
            />

            <br />
            <br />

            <button
                onClick={uploadWorkOrder}
                style={{
                    padding: "12px 24px",
                    background: "#2563eb",
                    color: "white",
                    border: "none",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontWeight: "600"
                }}
            >
                Upload Work Order
            </button>

        </div>

    );

}