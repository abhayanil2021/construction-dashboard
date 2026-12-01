import { Navigate, useLocation } from "react-router-dom";

export default function ProtectedRoute({ children, allowedRole }) {
  const location = useLocation();
  const role = sessionStorage.getItem("role");

  if (!role) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (role !== allowedRole) {
    const roleHome = {
      admin: "/admin",
      owner: "/owner",
      site_engineer: "/engineer",
      office_staff: "/office",
    };

    return <Navigate to={roleHome[role] || "/login"} replace />;
  }

  return children;
}
