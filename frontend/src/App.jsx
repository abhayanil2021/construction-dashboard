import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";

import Login from "./pages/Login";
import AdminDashboard from "./pages/AdminDashboard";
import EngineerDashboard from "./pages/EngineerDashboard";
import OfficeDashboard from "./pages/OfficeDashboard";
import OwnerDashboard from "./pages/OwnerDashboard";
import ProtectedRoute from "./components/ProtectedRoute";
import PdfToExcel from "./pages/PdfToExcel";
import MaterialsPage from "./pages/MaterialsPage";
import ProjectMaster from "./pages/ProjectMaster";
import ProjectDetails from "./pages/ProjectDetails";
import BoqPage from "./pages/BoqPage";
import WorkOrdersPage from "./pages/WorkOrdersPage";
import CreateWorkOrder from "./pages/oldCreateWorkOrder";
import AssignBoqPage from "./pages/AssignBoqPage";
import { WorkOrderProvider } from "./context/WorkOrderContext";
import UploadWorkOrder from "./pages/UploadWorkOrder";
import ViewWorkOrder from "./pages/ViewWorkOrder";
import MaterialConsumption from "./pages/MaterialConsumption";
import EngineerWorkOrders from "./pages/EngineerWorkOrders";
import AreaManagement from "./pages/AreaManagement";
import GenerateWorkOrder from "./pages/GenerateWorkOrder";
import EngineerMaterialConsumption from "./pages/EngineerMaterialConsumption";
import OfficeWorkRecords from "./pages/OfficeWorkRecords";
import SiteAttendance from "./pages/SiteAttendance";
import OfficeSiteAttendance from "./pages/OfficeSiteAttendance";

function PageNavigation() {
  const location = useLocation();
  const navigate = useNavigate();

  if (location.pathname === "/login") {
    return null;
  }

  return (
    <nav className="page-navigation" aria-label="Page navigation">
      <button
        type="button"
        className="page-navigation-button"
        onClick={() => navigate(-1)}
        disabled={window.history.length <= 1}
        aria-label="Go to previous page"
        title="Previous page"
      >
        <span aria-hidden="true">←</span>
        <span>Back</span>
      </button>
      <button
        type="button"
        className="page-navigation-button"
        onClick={() => navigate(1)}
        aria-label="Go to next page"
        title="Next page"
      >
        <span>Forward</span>
        <span aria-hidden="true">→</span>
      </button>
    </nav>
  );
}

function App() {
  return (
    <WorkOrderProvider>
      <BrowserRouter>
        <PageNavigation />
        <Routes>
          <Route path="/" element={<Navigate to="/login" />} />
          <Route path="/login" element={<Login />} />

          <Route path="/admin" element={<ProtectedRoute allowedRole="admin"><AdminDashboard /></ProtectedRoute>} />
          <Route path="/owner" element={<ProtectedRoute allowedRole="owner"><OwnerDashboard /></ProtectedRoute>} />
          <Route path="/engineer" element={<ProtectedRoute allowedRole="site_engineer"><EngineerDashboard /></ProtectedRoute>} />
          <Route path="/office" element={<ProtectedRoute allowedRole="office_staff"><OfficeDashboard /></ProtectedRoute>} />

          <Route path="/office/work-records" element={<ProtectedRoute allowedRole="office_staff"><OfficeWorkRecords /></ProtectedRoute>} />
          <Route path="/engineer/site-attendance" element={<ProtectedRoute allowedRole="site_engineer"><SiteAttendance /></ProtectedRoute>} />
          <Route path="/office/site-attendance" element={<ProtectedRoute allowedRole="office_staff"><OfficeSiteAttendance /></ProtectedRoute>} />
          <Route path="/project-master" element={<ProtectedRoute allowedRole="office_staff"><ProjectMaster /></ProtectedRoute>} />
          <Route path="/work-orders/:projectId/generate" element={<ProtectedRoute allowedRole="office_staff"><GenerateWorkOrder /></ProtectedRoute>} />
          <Route path="/engineer/material-consumption" element={<ProtectedRoute allowedRole="site_engineer"><EngineerMaterialConsumption /></ProtectedRoute>} />
          <Route path="/engineer/work-orders" element={<ProtectedRoute allowedRole="site_engineer"><EngineerWorkOrders /></ProtectedRoute>} />
          <Route path="/work-orders/:projectId/:workOrderId/material" element={<ProtectedRoute allowedRole="site_engineer"><MaterialConsumption /></ProtectedRoute>} />
          <Route path="/work-orders/:projectId/:workOrderId/area-management" element={<ProtectedRoute allowedRole="site_engineer"><AreaManagement /></ProtectedRoute>} />
          <Route path="/work-orders/:projectId/:workOrderId" element={<ProtectedRoute allowedRole="office_staff"><ViewWorkOrder /></ProtectedRoute>} />
          <Route path="/work-orders/:projectId/upload" element={<ProtectedRoute allowedRole="office_staff"><UploadWorkOrder /></ProtectedRoute>} />
          <Route path="/work-orders/:projectId/create" element={<CreateWorkOrder />} />
          <Route path="/work-orders/:projectId/assign-boq" element={<AssignBoqPage />} />
          <Route path="/engineer/work-orders/:workOrderId" element={<ProtectedRoute allowedRole="site_engineer"><EngineerWorkOrders /></ProtectedRoute>} />
          <Route path="/work-orders/:projectId" element={<ProtectedRoute allowedRole="office_staff"><WorkOrdersPage /></ProtectedRoute>} />
          <Route path="/project/:projectId" element={<ProtectedRoute allowedRole="office_staff"><ProjectDetails /></ProtectedRoute>} />
          <Route path="/office/pdf-to-excel" element={<ProtectedRoute allowedRole="office_staff"><PdfToExcel /></ProtectedRoute>} />
          <Route path="/office/materials" element={<ProtectedRoute allowedRole="office_staff"><MaterialsPage /></ProtectedRoute>} />
          <Route path="/project/:projectId/boq" element={<ProtectedRoute allowedRole="office_staff"><BoqPage selectionMode={true} /></ProtectedRoute>} />
        </Routes>
      </BrowserRouter>
    </WorkOrderProvider>
  );
}

export default App;
