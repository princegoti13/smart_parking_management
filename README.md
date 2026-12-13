# ParkSmart AI — AI-Powered Smart Parking Management System

[![License: MIT](https://img.shields.io/badge/License-MIT-emerald.svg)](LICENSE)
[![Stack: MERN + TypeScript](https://img.shields.io/badge/Stack-MERN%20%2B%20TypeScript-0f1e3d.svg)](#tech-stack)
[![Database: MongoDB](https://img.shields.io/badge/Database-MongoDB%208.x-10b981.svg)](#database-architecture)
[![AI Service: FastAPI + OpenCV](https://img.shields.io/badge/AI-FastAPI%20%2B%20OpenCV-blue.svg)](#ai-features)

A complete, production-oriented, responsive, real-time, and **AI-powered Smart Parking Management System** built using the **MERN Stack (MongoDB, Express.js, React.js, Node.js)** with **TypeScript** and a **Python FastAPI** computer vision microservice.

Designed for **residential societies, shopping malls, hospitals, colleges, offices, and commercial buildings**, with **three strictly separated role-based portals**:
1. **Admin Module**
2. **Security Guard Module**
3. **User Module**

---

## Table of Contents
- [Key Highlights](#key-highlights)
- [Tech Stack](#tech-stack)
- [System Architecture & Diagrams](#system-architecture--diagrams)
- [Three Role-Based Modules](#three-role-based-modules)
- [AI Capabilities](#ai-capabilities)
- [Database Architecture (23 Collections)](#database-architecture-23-collections)
- [REST API Endpoints](#rest-api-endpoints)
- [Project Folder Structure](#project-folder-structure)
- [Windows Local Development Setup](#windows-local-development-setup)
- [Docker Deployment](#docker-deployment)
- [Demo Login Credentials](#demo-login-credentials)
- [Testing & Quality Verification](#testing--quality-verification)
- [Database Backup & Restore](#database-backup--restore)
- [Troubleshooting](#troubleshooting)
- [License](#license)

---

## Key Highlights
- **Real-Time Telemetry**: Authenticated Socket.IO rooms (`role:ADMIN`, `role:USER`, `location:<id>`, `user:<id>`) automatically synchronize live parking maps, check-ins, check-outs, bookings, and notifications across connected clients.
- **Atomic Double-Booking Prevention**: Per-slot atomic MongoDB mutex locking + overlapping window validation prevents concurrent race conditions even on standalone MongoDB servers.
- **Financial Precision**: All monetary amounts are stored as **integer paise** (`INR`), calculated authoritatively on the backend, and persisted with per-session pricing snapshots.
- **Razorpay Test Mode & PDF Invoices**: Full order creation, HMAC-SHA256 signature verification, idempotent webhooks, cash collection recording, refunds, and downloadable PDF receipts (`pdfkit`).
- **Cryptographic QR Parking Passes**: HMAC-signed QR passes with zero exposed PII, supporting camera/image scanning (`jsQR`), expiry detection, and single-use revocation.
- **Indian Number Plate Normalization**: Automatically cleans and validates formats like `MH 12 - AB 1234` → `MH12AB1234`.
- **Timezone Standard**: Stores timestamps in UTC and formats output in `Asia/Kolkata` (configurable via `APP_TIMEZONE`).

---

## Tech Stack

### Frontend (`client/`)
- **React 18 + Vite + TypeScript**
- **Tailwind CSS** + custom shadcn/ui-style primitives (`navy`, `slate`, `emerald` theme with Light & Dark Mode)
- **React Router DOM**, **TanStack Query**, **Axios** (with automatic JWT refresh token rotation)
- **React Hook Form + Zod** validation
- **Recharts** (8 interactive Admin charts)
- **Lucide React** icons, **Framer Motion**, **Socket.IO Client**, **jsQR**

### Backend (`server/`)
- **Node.js + Express.js + TypeScript**
- **MongoDB + Mongoose ODM**
- **Socket.IO** (JWT-authenticated WebSockets)
- **JWT Access & Refresh Tokens** (HTTP-only cookies + rotation + reuse detection) + **bcryptjs**
- **Helmet**, strict **CORS**, **express-rate-limit**, request sanitization, **Multer** image uploads
- **Node Cron** (booking/pass expiry sweeps, overstay flags, subscription reminders)
- **Nodemailer** (SMTP with dev fallback), **Razorpay SDK**, **PDFKit**, **ExcelJS**

### AI Microservice (`ai-service/`)
- **Python FastAPI + Uvicorn**
- **OpenCV (`opencv-python-headless`) + NumPy + Pillow + PyTesseract**
- Graceful Node.js fallback when external AI keys or Python OCR binaries are unavailable.

---

## System Architecture & Diagrams

Full Mermaid diagrams (System Architecture, Use Case, DFD Level 0 & 1, ERD, Data Dictionary, and optional MongoDB Replica Set setup) are available in:
- [`docs/ARCHITECTURE_AND_DIAGRAMS.md`](docs/ARCHITECTURE_AND_DIAGRAMS.md)
- OpenAPI 3.0 Spec: [`docs/openapi.json`](docs/openapi.json)
- Postman Collection: [`docs/ParkSmart_AI_Postman_Collection.json`](docs/ParkSmart_AI_Postman_Collection.json)

---

## Three Role-Based Modules

### 1. Admin Module (`/admin`)
- **Command Center Dashboard**: Live MongoDB KPIs (locations, slot breakdowns, vehicles inside, entries/exits, daily & monthly revenue, pending payments, active complaints, occupancy %, average stay, peak hours) + 8 interactive Recharts visualizations.
- **Locations, Floors, Zones & Bulk Slots**: Multi-location management, floor/zone hierarchy, bulk slot creation, permanent resident assignment, and an **Interactive Color-Coded Live Map** (Green = Available, Red = Occupied, Orange = Reserved, Yellow = Maintenance, Gray = Disabled).
- **Operations & Governance**: User 360° accounts, Security Guard provisioning & shifts, Bookings (manual, approve, cancel, reschedule), Vehicles (authorize/block), Visitors, Entry/Exit Logs, Complaints with AI triage, Security Incidents, Direct Guard Messaging, Broadcast Notifications, Audit Logs, and Global Settings.
- **Finance & Reports**: Server-side pricing rules, discount coupons, subscriptions, payment ledger with refunds, and **CSV / Excel (`.xlsx`) / PDF / Print** exports.

### 2. Security Guard Module (`/guard`)
- **Location-Scoped Gate Console**: Strictly restricted on the backend to the guard's assigned parking location and gate.
- **Vehicle Entry & Exit**: Manual or AI-assisted check-in (prevents duplicate active sessions and blocked vehicles), live exit fee preview, cash collection recording, and automatic slot release.
- **AI Number Plate Scanner & QR Verifier**: Webcam live capture + image upload + `jsQR` scanning + manual fallback with visual confirmation required before check-in.
- **Visitor Parking & Incidents**: Register walk-in visitors with QR passes, view expected bookings, report unauthorized parking/damage, and message Admin directly.

### 3. User Module (`/user`)
- **Self-Service Portal**: Public registration strictly assigns the `USER` role.
- **Vehicles, Finder & Reservations**: Register multiple vehicles, search live location availability, filter by EV/Accessible bays, get AI slot recommendations, apply discount coupons, and pay via Razorpay Test Mode.
- **Live Session, Passes & Subscriptions**: Live parking timer, `+1h` session extension, digital QR pass wallet, guest parking invites, daily/weekly/monthly/resident passes, complaints with satisfaction rating, and **Multilingual AI Chatbot**.

---

## AI Capabilities
1. **AI Number Plate Recognition (ANPR)**: OpenCV preprocessing + contour detection + Tesseract OCR via FastAPI (`POST /api/ai/anpr/recognize`) with plate normalization and mandatory human confirmation.
2. **AI Slot Recommendation**: Ranks genuinely available & compatible slots using EV charger availability, accessibility flags, distance from entry gate, and historical turnover (`POST /api/ai/recommend-slots`).
3. **AI Demand Prediction**: Analyzes historical `parking_sessions` for hourly occupancy, weekday trends, peak hours, and projected daily revenue — explicitly reporting when historical data (<10 records) is insufficient (`GET /api/ai/demand-prediction`).
4. **Multilingual AI Chatbot**: Supports **English, Hindi (`हिंदी`), and Gujarati (`ગુજરાતી`)**, backed strictly by authorized user-scoped MongoDB queries (supports optional `GEMINI_API_KEY` or built-in verified rule engine) (`POST /api/ai/chatbot`).
5. **AI Complaint Classification & Anomaly Detection**: Auto-suggests complaint category/priority/resolution and flags excessive parking durations, repeated failed payments, and stale bookings.

---

## Database Architecture (23 Collections)
Default local connection: `mongodb://127.0.0.1:27017/smart_parking_management`

`users`, `parking_locations`, `parking_floors`, `parking_zones`, `parking_slots`, `vehicles`, `bookings`, `parking_sessions`, `parking_passes`, `visitors`, `payments`, `invoices`, `pricing_rules`, `subscriptions`, `complaints`, `incidents`, `notifications`, `guard_shifts`, `messages`, `coupons`, `audit_logs`, `ai_recognition_logs`, `system_settings`.

---

## REST API Endpoints
All routes are mounted under `/api`:
`/auth`, `/users`, `/guards`, `/locations`, `/floors`, `/zones`, `/slots`, `/vehicles`, `/bookings`, `/parking-sessions`, `/entry`, `/exit`, `/visitors`, `/parking-passes`, `/payments`, `/invoices`, `/pricing`, `/subscriptions`, `/coupons`, `/complaints`, `/incidents`, `/notifications`, `/messages`, `/reports`, `/analytics`, `/ai`, `/settings`, `/audit-logs`, `/health`.

---

## Project Folder Structure

```text
smart-parking-management/
├── client/                     # React + Vite + TypeScript frontend
│   ├── src/
│   │   ├── components/         # Reusable UI primitives & interactive SlotMapGrid
│   │   ├── context/            # AuthContext, ThemeContext, SocketContext
│   │   ├── layouts/            # PublicLayout & role-aware DashboardLayout
│   │   ├── pages/
│   │   │   ├── public/         # Home, About, Features, Locations, Pricing, Auth
│   │   │   ├── admin/          # Admin Dashboard, Facility, Operations, Finance & AI
│   │   │   ├── guard/          # Gate Console, Entry/Exit, ANPR, QR, Visitors, Incidents
│   │   │   └── user/           # User Dashboard, Booking, Vehicles, Passes, AI Chatbot
│   │   ├── routes/             # Role-based ProtectedRoute
│   │   ├── services/           # Axios client with refresh token interceptor
│   │   └── utils/              # INR paise formatting & Asia/Kolkata time helpers
│   └── package.json
├── server/                     # Node.js + Express + TypeScript backend
│   ├── src/
│   │   ├── config/             # Zod env validation & MongoDB connection
│   │   ├── controllers/        # Auth controller
│   │   ├── jobs/               # Node-cron background sweeps
│   │   ├── middleware/         # JWT auth, RBAC, Multer, sanitizer, error handler
│   │   ├── models/             # All 23 Mongoose schemas & indexes
│   │   ├── routes/             # Complete REST API routers
│   │   ├── seeds/              # Idempotent MongoDB demo seeder
│   │   ├── services/           # Pricing, QR Pass, Invoice PDF, Razorpay, AI, Email, Audit
│   │   ├── sockets/            # Authenticated Socket.IO server
│   │   └── tests/              # Vitest unit & Supertest integration tests
│   └── package.json
├── ai-service/                 # Python FastAPI OpenCV + OCR microservice
│   ├── main.py
│   ├── services/
│   ├── tests/
│   └── requirements.txt
├── tests/                      # Playwright E2E tests
├── docs/                       # OpenAPI JSON, Postman Collection, Diagrams & Data Dictionary
├── docker-compose.yml
├── LICENSE
└── README.md
```

---

## Windows Local Development Setup

### 1. Prerequisites
1. Install **Node.js LTS** (v20+ or v22+).
2. Install **MongoDB Community Server** (v7/v8) and **MongoDB Compass**.
3. Start MongoDB service:
   ```powershell
   net start MongoDB
   ```
   Connect MongoDB Compass to: `mongodb://127.0.0.1:27017/smart_parking_management`
4. *(Optional for AI Vision)* Install **Python 3.10–3.13** and **Tesseract OCR**.

### 2. Install & Configure
```powershell
# 1. Install root, server, and client dependencies
npm run setup

# 2. Configure environment files
copy server\.env.example server\.env
copy client\.env.example client\.env

# 3. Seed demo data into MongoDB
npm run seed

# 4. Start backend (5000) and frontend (5173) concurrently
npm run dev
```

### 3. Start Optional Python AI Service
```powershell
cd ai-service
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 4. Application URLs
- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:5000/api`
- **Health Endpoint**: `http://localhost:5000/api/health`
- **AI Microservice**: `http://localhost:8000/health`

---

## Docker Deployment
```bash
docker compose up --build -d
```
> MongoDB binds strictly to `127.0.0.1:27017` and is never exposed publicly. For production reverse-proxy TLS/HTTPS, place Nginx/Caddy in front of the `client` container with Let's Encrypt certificates.

---

## Demo Login Credentials
All seeded records are tagged `isDemoData: true` for development testing:

| Role | Email | Password | Scope |
|---|---|---|---|
| **Admin** | `admin@parksmart.local` | `Admin@ParkSmart2026` | Full system access |
| **Security Guard 1** | `guard1@parksmart.local` | `Guard@ParkSmart2026` | Skyline Residency (`LOC-SKY`) |
| **Security Guard 2** | `guard2@parksmart.local` | `Guard@ParkSmart2026` | Metro Central Mall (`LOC-MCM`) |
| **Security Guard 3** | `guard3@parksmart.local` | `Guard@ParkSmart2026` | Apex Care Hospital (`LOC-ACH`) |
| **User (1–20)** | `user1@parksmart.local` .. `user20@parksmart.local` | `User@ParkSmart2026` | Self-service user portal |

---

## Testing & Quality Verification

```powershell
npm run typecheck   # TypeScript verification (server + client)
npm run lint        # ESLint verification (server + client)
npm run build       # Production build (server tsc + client vite build)
npm run test        # Vitest unit, Supertest MongoDB integration & React component tests
npm run test:e2e    # Playwright end-to-end tests (requires running dev/preview servers)
```

---

## Database Backup & Restore
- **Backup**:
  ```powershell
  mongodump --db smart_parking_management --out .\backups\backup-latest
  ```
- **Restore**:
  ```powershell
  mongorestore --db smart_parking_management .\backups\backup-latest\smart_parking_management
  ```

---

## Troubleshooting
- **`ECONNREFUSED` / `ETIMEDOUT 127.0.0.1:27017`**: Ensure MongoDB Community Server is running (`net start MongoDB`).
- **Port `5000` or `5173` already in use**: Free the port or update `PORT` in `server/.env` and `VITE_API_URL` in `client/.env`.
- **Camera permission denied in Guard ANPR / QR scanner**: Use the built-in image upload or manual plate/pass code fallback.
- **External API keys blank**: Razorpay falls back to local Test Mode HMAC verification; Gemini chatbot falls back to the verified MongoDB rule engine; SMTP logs emails to console in development.

---

## License
This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
