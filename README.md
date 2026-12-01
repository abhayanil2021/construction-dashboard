# Construction Project Management System

A full-stack web application designed to streamline construction project operations, manage resources and monitor on-site activities through a centralized platform.

## Project Overview

The Construction Project Management System is designed to digitize and simplify construction management workflows. It provides a centralized platform for managing projects, Bills of Quantities (BOQs), work orders, materials, contractors, daily work progress and running account (RA) bills.

The application uses role-based dashboards to provide different functionalities to administrators, office staff, site engineers and owners.

## Key Features

### 1. Project Management
- Centralized project master.
- Project details and status tracking.
- BOQ document management.
- Project-wise work order management.

### 2. BOQ Management
- Upload and process BOQ Excel files.
- Retrieve BOQ sheet information.
- Manage project-specific BOQ items.

### 3. Work Order Management
- Generate and manage work orders.
- Work order approval workflows.
- Contractor-wise work allocation.
- Work order records and tracking.

### 4. Material Management
- Centralized material inventory.
- Material allocation to work orders.
- Track material consumption.
- Monitor material usage across projects.

### 5. Daily Work Progress
- Record daily construction activities.
- Track work quantities and progress.
- Maintain site-level work records.

### 6. RA Bill Management
- Create and manage RA bills.
- Maintain bill items and project records.
- Track work-related billing information.

### 7. Reporting and Excel Export
- Generate Excel reports.
- Export approved work records.
- Retrieve project-wise information.
- Support administrative reporting.

### 8. Role-Based Dashboards
- Admin Dashboard
- Office Staff Dashboard
- Site Engineer Dashboard
- Owner Dashboard

## Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React.js, Vite, JavaScript |
| Backend | Python, FastAPI |
| Database | SQLite |
| PDF Processing | pdfplumber |
| Data Processing | Pandas, NumPy |
| Excel Processing | OpenPyXL, ExcelJS |
| Authentication | bcrypt |
| API Communication | REST APIs |

## System Architecture

The application follows a client-server architecture.

1. The React frontend provides the user interface.
2. The FastAPI backend handles business logic and API requests.
3. SQLite stores application data.
4. The backend processes uploaded documents and manages project records.
5. The frontend retrieves and displays information through REST API endpoints.

## Project Structure

```text
construction-project-management-system/
│
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   └── ...
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── ...
│
├── database/
│   └── ...
│
├── README.md
└── .gitignore
```

## Installation and Setup

### Prerequisites

- Python 3.10 or later
- Node.js and npm
- Git

### Backend Setup

Navigate to the backend directory:

```bash
cd backend
```

Install the required Python dependencies:

```bash
pip install -r requirements.txt
```

Start the FastAPI development server:

```bash
python -m uvicorn main:app --reload
```

The backend API will be available at:

```text
http://127.0.0.1:8000
```

FastAPI documentation:

```text
http://127.0.0.1:8000/docs
```

### Frontend Setup

Open another terminal and navigate to the frontend directory:

```bash
cd frontend
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL displayed in the terminal.

## Future Enhancements

- Facial recognition-based worker attendance.
- Advanced material inventory and stock reconciliation.
- Automated construction progress monitoring.
- Enhanced analytics and project performance reporting.
- Improved authentication and access control.

## Project Status

Under active development.

---

**Built to improve visibility, coordination and operational efficiency in construction project management.**
