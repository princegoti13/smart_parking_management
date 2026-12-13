# Architecture, Diagrams, Data Dictionary & Replica Set Guide

## 1. System Architecture Diagram

```mermaid
flowchart TB
    Client["React 18 + Vite + Tailwind + Socket.IO Client"]
    API["Express.js REST API + Socket.IO Server (Node 22 + TS)"]
    AI["Python FastAPI Vision & Analytics Service (OpenCV + OCR)"]
    DB[("MongoDB 8.x (smart_parking_management)")]
    RZP["Razorpay Test Mode Gateway"]
    SMTP["Nodemailer SMTP / Fallback"]

    Client -->|HTTPS / REST + Cookies + JWT| API
    Client <-->|Authenticated WebSockets| API
    API <-->|Mongoose ODM (23 Collections)| DB
    API -->|ANPR Image / Demand| AI
    API -->|Orders & HMAC Verification| RZP
    API -->|Verification & Alerts| SMTP
```

## 2. Use Case Diagram

```mermaid
flowchart LR
    Admin((Admin))
    Guard((Security Guard))
    User((User / Resident))

    Admin --> UC1["Manage Locations, Floors, Zones & Slots"]
    Admin --> UC2["Manage Users, Guards & Shifts"]
    Admin --> UC3["Configure Pricing Rules & Coupons"]
    Admin --> UC4["Monitor Revenue, AI Demand & Export Reports"]
    Admin --> UC5["Resolve Complaints & Incidents"]

    Guard --> UC6["Vehicle Entry & Exit Check-Out"]
    Guard --> UC7["AI ANPR Plate Scan & QR Pass Verify"]
    Guard --> UC8["Visitor Registration & Incident Reporting"]

    User --> UC9["Register Vehicles & Find Real-Time Parking"]
    User --> UC10["Online Booking, Razorpay Payment & QR Pass"]
    User --> UC11["Subscriptions, Guest Passes & AI Chatbot"]
```

## 3. Data Flow Diagram — Level 0 (Context)

```mermaid
flowchart LR
    U["User / Driver"] -->|Reservation, Vehicle Info, Payment| SYS["ParkSmart AI System"]
    G["Security Guard"] -->|Plate Scan, Gate Entry/Exit, Incident| SYS
    A["Administrator"] -->|Locations, Tariffs, Guard Shifts| SYS
    SYS -->|QR Pass, Live Slot Map, PDF Invoice| U
    SYS -->|Slot Assignment, Pass Validity| G
    SYS -->|Analytics Charts, Reports, Alerts| A
```

## 4. Data Flow Diagram — Level 1

```mermaid
flowchart TD
    P1["1.0 Auth & RBAC"] --> DB1[("users, audit_logs")]
    P2["2.0 Slot & Booking Engine"] --> DB2[("parking_locations, parking_slots, bookings")]
    P3["3.0 Gate Entry/Exit & QR"] --> DB3[("parking_sessions, parking_passes, visitors")]
    P4["4.0 Billing & Razorpay"] --> DB4[("pricing_rules, payments, invoices, subscriptions")]
    P5["5.0 AI Vision & Analytics"] --> DB5[("ai_recognition_logs, complaints, incidents")]
```

## 5. Database Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS ||--o{ VEHICLES : owns
    USERS ||--o{ BOOKINGS : places
    USERS ||--o{ SUBSCRIPTIONS : holds
    PARKING_LOCATIONS ||--o{ PARKING_FLOORS : contains
    PARKING_FLOORS ||--o{ PARKING_ZONES : contains
    PARKING_ZONES ||--o{ PARKING_SLOTS : contains
    PARKING_SLOTS ||--o{ BOOKINGS : reserved_for
    PARKING_SLOTS ||--o{ PARKING_SESSIONS : occupied_by
    BOOKINGS ||--o| PARKING_PASSES : generates
    PARKING_SESSIONS ||--o| PAYMENTS : settled_by
    PAYMENTS ||--o| INVOICES : produces
```

## 6. Data Dictionary (23 MongoDB Collections)

| # | Collection | Purpose | Key Unique / Compound Indexes |
|---|---|---|---|
| 1 | `users` | Admin, Security Guard, and User accounts | `email` (unique), `employeeId` (partial unique) |
| 2 | `parking_locations` | Facilities (societies, malls, hospitals, offices) | `code` (unique), `isActive + isDeleted` |
| 3 | `parking_floors` | Floors within a location | `locationId + floorNumber` (unique) |
| 4 | `parking_zones` | Zones per floor with gate proximity | `locationId + code` (unique) |
| 5 | `parking_slots` | Individual bays with status & vehicle compatibility | `locationId + slotNumber` (unique) |
| 6 | `vehicles` | Normalized Indian registration plates & owner links | `registrationNumber` (partial unique when active) |
| 7 | `bookings` | Advance reservations with pricing snapshot | `bookingCode` (unique), `slotId + status + startTime + endTime` |
| 8 | `parking_sessions` | Active & completed gate check-in/out records | `ticketNumber` (unique), `registrationNumber` (partial unique when ACTIVE) |
| 9 | `parking_passes` | HMAC-signed QR passes for bookings/sessions/guests | `passCode` (unique), `verificationToken` (unique) |
| 10 | `visitors` | Walk-in & host-invited guest vehicles | `locationId + approvalStatus`, `hostUserId` |
| 11 | `payments` | Razorpay Test Mode & Cash ledger (integer paise) | `transactionId` (unique), `razorpayOrderId` (partial unique) |
| 12 | `invoices` | Digital tax invoices & PDF receipts | `invoiceNumber` (unique), `paymentId` (unique) |
| 13 | `pricing_rules` | Hourly, daily, weekly, monthly, weekend & holiday rules | `locationId + vehicleType + isVisitorRule` |
| 14 | `subscriptions` | Daily/Weekly/Monthly/Resident permanent passes | `subscriptionCode` (unique), `registrationNumber + locationId` |
| 15 | `complaints` | User complaints with AI triage metadata | `complaintCode` (unique), `status + priority` |
| 16 | `incidents` | Security & unauthorized parking reports | `incidentCode` (unique), `locationId + status` |
| 17 | `notifications` | Real-time & historical user alerts | `userId + isRead + createdAt` |
| 18 | `guard_shifts` | Guard shift schedules, gates & task checklists | `guardId + shiftDate`, `locationId + status` |
| 19 | `messages` | Direct Admin ↔ Security Guard communications | `senderId + recipientId + createdAt` |
| 20 | `coupons` | Promotional discount coupons | `code` (unique) |
| 21 | `audit_logs` | Immutable security & administrative audit trail | `createdAt`, `actorId` |
| 22 | `ai_recognition_logs` | ANPR scan history, confidence & guard confirmations | `normalizedPlate`, `createdAt` |
| 23 | `system_settings` | Global policy limits & timezone/currency settings | `key` (unique) |

## 7. Local MongoDB Single-Node Replica Set Guide (Optional for Multi-Document Transactions)

ParkSmart AI uses atomic conditional updates (`findOneAndUpdate` + unique partial indexes) so it works out-of-the-box on a **standalone** local MongoDB server. If you wish to enable MongoDB multi-document transactions locally:

1. Edit `C:\Program Files\MongoDB\Server\8.3\bin\mongod.cfg` and add:
   ```yaml
   replication:
     replSetName: "rs0"
   ```
2. Restart the MongoDB service.
3. Run `mongosh --eval "rs.initiate()"` once.
