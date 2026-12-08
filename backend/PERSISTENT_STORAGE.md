# Render persistent storage setup

The backend currently uses SQLite. Render's default filesystem is ephemeral, so local database files and uploaded BOQ/work-order files can disappear when a service restarts, spins down, or redeploys.

## Before changing the live service

1. **Back up the current live database while it still contains the data you need.** A deploy or restart can erase the current ephemeral copy. Do not assume this code change recovers previously lost rows.
2. In Render, open the backend Web Service. The Free compute plan does not support persistent disks.
3. Upgrade the service to a paid compute plan if you want to keep SQLite, then open **Disks** and attach a disk with mount path `/var/data`.
4. In **Environment**, add:
   - `DATABASE_PATH=/var/data/database.db`
   - `UPLOAD_FOLDER=/var/data/uploads`
5. Save the settings and deploy. Confirm the service starts and verify existing projects, materials, BOQs, and uploads before relying on it.

The code now reads these environment variables. If they are absent, it keeps the existing repository-relative paths for local development. On Render, it logs a warning when the database path is not configured.

## Important

A persistent disk only protects files written under its mount path. The database and uploaded files must both use the paths above. Persistent disks are not available on Render Free services.

For a production system used by multiple people, a managed PostgreSQL database is generally a stronger long-term design than SQLite on a single service disk. That requires a proper database migration; simply setting `DATABASE_URL` will not convert this SQLite application.
