# RAILCONNECT — Smart Railway Reservation & Operations Management System

A full-stack railway reservation, operations management, and relational DBMS learning platform built with **React + TypeScript + Tailwind CSS**, **Node.js + Express + TypeScript**, and **MariaDB / MySQL 8.0 (`mysql2/promise`)**.

> **Disclaimer:** Academic railway reservation simulation only. Not affiliated with IRCTC or Indian Railways.

---

## Architecture

- **Frontend (`frontend/`)**: React 19, TypeScript, Tailwind CSS v4, React Router, TanStack Query, React Hook Form + Zod, Recharts, Lucide Icons, Axios.
- **Backend (`backend/`)**: Express.js, TypeScript, `mysql2/promise` singleton connection pool, JWT + `bcryptjs` authentication, Helmet, CORS, rate limiting, Zod validation, structured JSON logging, and centralized database diagnostics.
- **Database (`backend/src/db/sql/`)**: 22 relational InnoDB tables, foreign keys, check constraints, composite indexes, 4 SQL views, 6 triggers, 2 stored procedures, and ACID transactions with `SELECT ... FOR UPDATE` row-level locking to prevent segment overlap double-bookings.

---

## Prerequisites (Windows)

1. **Node.js 20+** (verified with `v24.21.0` & `npm 11.19.0`).
2. **MariaDB Server 10.6+** or **MySQL Server 8.0+** running on `localhost:3306`.

> **PowerShell Note:** If Windows PowerShell blocks `npm` (`npm.ps1 cannot be loaded`), use `npm.cmd` in PowerShell or run commands from Command Prompt (`cmd`).

---

## Quick Start on Windows

### Step 1: Start MariaDB / MySQL Service
Ensure your MariaDB or MySQL Windows service (e.g., `MySQL80` or `MariaDB`) is running on port `3306`.

### Step 2: Configure Environment Variables
Edit `backend/.env` (created from `backend/.env.example`, ignored by git):

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
JWT_SECRET=replace_with_a_secure_random_secret_min_32_chars

DB_HOST=localhost
DB_PORT=3306
DB_USER=railconnect_user
DB_PASSWORD=your_password
DB_NAME=railconnect_db
DB_CONNECTION_LIMIT=10

# Optional admin account used by `npm run db:setup` to create database & grant privileges
DB_ADMIN_USER=root
DB_ADMIN_PASSWORD=your_mysql_root_password
```

### Step 3: Install Dependencies (if not already installed)
```cmd
setup.bat
```
Or manually:
```cmd
npm.cmd install
npm.cmd install --prefix backend
npm.cmd install --prefix frontend
```

### Step 4: Initialize, Migrate, Seed & Verify Database
```cmd
npm.cmd run db:setup
npm.cmd run db:seed
npm.cmd run db:verify
```
Or run `check-db.bat` anytime to verify connectivity, tables, foreign keys, views, triggers, procedures, and CRUD transactions.

### Step 5: Start Frontend & Backend
```cmd
npm.cmd run dev
```
Or double-click / run `start.bat`.

- **Passenger Portal:** http://localhost:5173
- **Backend Health Check:** http://localhost:5000/api/health
- **Database Health Check:** http://localhost:5000/api/health/database

---

## Seeded Demo Accounts

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@railconnect.in` | `Admin@1234` | Full CRUD, Dashboard, Waitlist Promotion, Users/Roles, SQL Admin & Sandbox |
| **Staff** | `staff@railconnect.in` | `Admin@1234` | Schedules, Bookings, Payments, Cancellations, Waitlist, Reports |
| **Passenger** | `aarav@railconnect.in` | `Passenger@1234` | Search Trains, Multi-Step Booking, PNR Enquiry, Trip Cancellation |
| **SQL Student** | `student@railconnect.in` | `Student@1234` | Read-Only SQL Command Center & Database Explorer |

---

## Available npm Scripts (Root)

- `npm.cmd run dev` — Run backend (port 5000) and frontend (port 5173) concurrently
- `npm.cmd run db:setup` — Create database/user privileges (if `DB_ADMIN_USER` set) & run migrations
- `npm.cmd run db:migrate` — Apply idempotent schema, views, triggers, and stored procedures
- `npm.cmd run db:seed` — Seed demo stations, trains, coaches, seats, routes, schedules & bookings
- `npm.cmd run db:verify` — Verify `SELECT 1`, tables, FKs, views, triggers, procedures & CRUD transaction
- `npm.cmd run typecheck` — TypeScript check for backend and frontend
- `npm.cmd run build` — Compile backend (`dist/`) and frontend (`dist/`)
- `npm.cmd run lint` — ESLint check on frontend
- `npm.cmd run test` — Run test suites

---

## Troubleshooting Database Connections

- **ECONNREFUSED:** Start the `MySQL80` or `MariaDB` Windows service (`services.msc`) and verify `DB_PORT=3306`.
- **ER_ACCESS_DENIED_ERROR (1045):** Check `DB_USER`, `DB_PASSWORD`, or `DB_ADMIN_PASSWORD` in `backend/.env`.
- **ER_BAD_DB_ERROR (1049):** Run `npm.cmd run db:setup` to create `railconnect_db`.
- **OneDrive / Application Control Policy Warning:** If Windows App Control blocks native `.node` test runners (`vitest`), backend tests use Node's built-in `tsx --test` runner which avoids native addon loading.
