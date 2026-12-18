# ParkSmart Nagpur — Complete Feature Guide

ParkSmart Nagpur is a web application that makes hidden side-lane parking in Nagpur (Sitabuldi, Dharampeth, and Sadar) **visible, trusted, and legal**.

> **Core Principle:** A location is shown as legal parking **only after an admin has verified it**. Legal verification is always separate from live availability. Availability reports expire after **30 minutes** (reverting to `"Availability not confirmed"`), and the **Trust Score** measures reliability of information—not a guarantee of an empty spot.

---

## 1. Tech Stack & Architecture

- **Frontend:** React 19, Vite 8, React Router 7, Tailwind CSS 3, Lucide Icons, Recharts
- **Maps & QR:** Leaflet / React Leaflet (OpenStreetMap), `leaflet.heat` (demand heatmap), `qrcode` + `html5-qrcode`
- **Forms & Validation:** React Hook Form + Zod (`@hookform/resolvers`)
- **Internationalization:** `react-i18next` — **English (`en`)**, **हिन्दी (`hi`)**, **मराठी (`mr`)**
- **Backend / Database:** Supabase (Postgres, Auth, Storage, Realtime, RPCs) — no custom backend server; privileged rules are enforced in Postgres via Row-Level Security (RLS) and `SECURITY DEFINER` RPCs
- **Preview Mode:** If Supabase environment variables are not set, the app runs in read-only preview mode using demo data (`src/data/demoData.js`)

---

## 2. User Roles & Permissions

| Role | Capabilities |
| --- | --- |
| **Guest** | Browse map/list, filter lanes, view "Best Near Me", inspect lane details, check legal status & Trust Score, get Google Maps directions, scan QR codes to view a lane, switch language |
| **Driver** | Everything Guest can do + report availability (with anti-spam cooldown), check in / check out (manual or QR), view parking history, manage favourites, file complaints, view notifications, manage profile & delete account |
| **Contributor** | Everything Driver can do + suggest new parking lanes with photos & GPS coordinates, edit pending/info-requested submissions, withdraw submissions, track verification status |
| **Lane Partner** | Everything Driver can do + claim a lane, confirm availability and temporarily close/reopen **only their assigned lanes**, view reports & complaints on their lanes |
| **Admin** | Full moderation & operations: analytics dashboard, verification queue (approve / reject / request info), lane management, user & role management, partner claim approvals, complaint resolution, QR sticker generation/printing/revocation, demand heatmap, audit logs |

*Note: Public sign-up only creates **Driver** or **Contributor** accounts. **Lane Partner** and **Admin** roles are assigned by an admin.*

---

## 2A. Feature Count Summary (User, Contributor, Admin)

| Role | Role-Specific Features | Total Accessible Features |
| --- | --- | --- |
| **User (Guest + Driver)** | **16** (7 Guest + 9 Driver) | **16** |
| **Contributor** | **4** (on top of User) | **20** |
| **Admin** | **9** (on top of User, Contributor & Partner) | **32** *(all features)* |

*(Additionally, **Lane Partner** has **3** partner-specific features: claim a lane, confirm availability on assigned lanes, and temporarily close/reopen assigned lanes.)*

### 1. User Features — 16 Features (7 Guest + 9 Driver)
**Guest (7 features — no sign-in required):**
1. Interactive parking map & list view (`/`)
2. Search & multi-filter panel (area, availability, 2W/4W vehicle type, legal now, min Trust Score)
3. "Best Near Me" smart recommendations with distance & explanation
4. Parking lane details (`/lane/:id`) with live IST legal status, availability, and capacity
5. Explainable Trust Score breakdown (0–100)
6. Google Maps directions & QR code lane resolver (`/scan`, `/q/:token`)
7. Multi-language switcher (English, हिन्दी, मराठी)

**Driver (9 additional features — sign-in required):**
8. Email/password authentication, registration, and password reset
9. Crowd-sourced availability reporting (with anti-spam cooldown)
10. QR & manual parking check-in / check-out (single active session enforced)
11. Driver dashboard (`/dashboard`)
12. Parking session history (`/history`)
13. Saved favourite lanes
14. Incorrect-info & issue complaints (`/complaints`)
15. In-app notifications (`/notifications`)
16. Profile management, preferred vehicle/language, and account deletion (`/profile`)

### 2. Contributor Features — 4 Dedicated Features (20 Total with User)
1. Suggest a new parking lane with GPS coordinates on `MapPicker` (`/contributor/new`)
2. Upload lane photos (`PhotoUploadField`) and enter hours, 2W/4W capacity, and restrictions
3. Contributor dashboard to track all submitted lanes and review statuses (`/contributor`)
4. Edit pending/info-requested submissions or withdraw a submission (`/contributor/submissions/:id`)

### 3. Admin Features — 9 Dedicated Features (32 Total across the app)
1. Admin analytics dashboard with Recharts visualizations (`/admin`)
2. Verification queue to review contributor submissions (`/admin/verification`)
3. Approve, reject, or request more info on lane submissions (`/admin/verification/:id`)
4. Lane management: edit verified lanes, hours, capacity, and closure status (`/admin/lanes`, `/admin/lanes/:id`)
5. Complaint moderation & resolution (`/admin/complaints`)
6. User & role management (`/admin/users`)
7. Lane Partner claim approvals & management (`/admin/partners`)
8. QR sticker generation, A4 3-column printable sheets, and token revocation (`/admin/qr`)
9. Anonymized search demand heatmap (`/admin/heatmap`) & audit logs (`/admin/audit`)

---

## 3. Core Features by Area

### A. Explore Map & Recommendations (`/`)
- **Interactive Map & List Views:** Switch between map markers (color-coded by availability) and a scrollable list of lanes (`ExplorePage.jsx`).
- **Search & Filters (`FilterBar.jsx`):**
  - Search by lane name or area
  - Vehicle toggle: **2-Wheeler (`2w`)** vs **4-Wheeler (`4w`)**
  - Filter by **Area** (Sitabuldi, Dharampeth, Sadar), **Availability** (`available`, `limited`, `full`, `unknown`), **Legal now** only, and **Minimum Trust Score**
- **Best Near Me (`recommend.js`):** Ranks legally usable, vehicle-compatible lanes using GPS distance (if allowed), Trust Score, and availability, with a one-line explanation for each recommendation.
- **Realtime Updates:** Subscribes to Supabase Realtime for live availability updates (`live` / offline indicator).

### B. Parking Lane Details (`/lane/:id` & Explore Side Panel/Sheet)
Implemented in `ZoneDetail.jsx` and `LanePages.jsx`:
- **Legal Status Card:** Shows whether parking is **Legal now**, **Not legal now · opens `<time>`**, or **Temporarily closed** (using `Asia/Kolkata` / IST time), along with allowed hours and closure reasons.
- **Availability Card:** Shows the latest crowd/partner status (`available`, `limited`, `full`, or `Availability not confirmed`), how many minutes ago it was reported, and **2-Wheeler / 4-Wheeler capacity**.
- **Trust Score Breakdown (`Badges.jsx`):** 0–100 score explaining verification (40), freshness (30), report agreement (20), partner confirmation (10), and complaint deductions.
- **Warnings & Notes:** Displays demo notices, parking restrictions, and road notes.
- **Actions:**
  - **Directions:** Opens external navigation for the selected vehicle (`2w` / `4w`)
  - **Report Availability:** Opens `ParkingReportForm` modal with 4 status options, optional note (200 chars), and per-user cooldown enforcement
  - **Report Incorrect Info:** Opens `ComplaintForm` modal
  - **Favourites & Share:** Save/remove favourites and share or copy the `/lane/:id` link

### C. QR Check-In & Check-Out (`CheckInPanel.jsx`, `/scan`, `/q/:token`)
- **QR Scanner (`/scan`) & Resolver (`/q/:token`):** Drivers scan a lane's QR sticker; `/q/:token` resolves the token via RPC, stores it briefly in `sessionStorage`, and redirects to `/lane/:id` without keeping the token in browser history.
- **Check-In / Check-Out:** Signed-in drivers can check in (2W or 4W) when parking is legal and capacity allows, see live parked duration, and check out. Enforces one open session per driver at the database level.

### D. Driver Account & Tools
- **Auth (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/auth/callback`):** Email/password auth, role selection (Driver/Contributor), password reset.
- **Dashboard (`/dashboard`), History (`/history`), Notifications (`/notifications`), Complaints (`/complaints`), Profile (`/profile`):** View open sessions, past check-ins, favourites, notifications, submitted complaints, preferred vehicle, language, and account deletion.

### E. Contributor Workflow
- **Dashboard (`/contributor`), Suggest Lane (`/contributor/new`), Submission Detail (`/contributor/submissions/:id`):**
  - Pick coordinates on `MapPicker`
  - Enter lane name, area, 2W/4W capacity, allowed hours, restrictions, road notes
  - Upload photos (`PhotoUploadField`)
  - Track review status, edit if pending/info requested, or withdraw submission

### F. Lane Partner Workflow
- **Claim a Lane (`/partner/claim`):** Signed-in users can submit a partner claim for an unclaimed lane.
- **Partner Dashboard (`/partner`):** Assigned partners can one-tap confirm availability, temporarily close/reopen their lane with a reason, and monitor reports & complaints on their lanes.

### G. Admin Operations (`/admin/*`)
- **Dashboard (`/admin`):** Overview metrics and Recharts visualizations (availability distribution, etc.).
- **Verification Queue (`/admin/verification`, `/admin/verification/:id`):** Review contributor submissions and approve, reject, or request more info.
- **Lane Management (`/admin/lanes`, `/admin/lanes/:id`):** Edit verified lanes, hours, capacity, and closure status.
- **Complaints (`/admin/complaints`), Users (`/admin/users`), Partners (`/admin/partners`):** Resolve complaints, manage user roles, and approve/revoke lane partners.
- **QR Stickers (`/admin/qr`):** Generate, print (A4 3-column sticker sheet), and revoke QR tokens for lanes.
- **Demand Heatmap (`/admin/heatmap`):** Visualizes anonymized search demand using `leaflet.heat`.
- **Audit Logs (`/admin/audit`):** Tracks admin and moderation actions.

---

## 4. Project Structure Quick Map

```text
src/
  components/
    common/        # Shared UI primitives (Button, Card, Badge, Modal, Segmented, Banners, ErrorBoundary)
    forms/         # Reusable FormField, LoginForm, RegisterForm, ParkingReportForm, ComplaintForm, etc.
    layout/        # AppShell, AdminLayout, navigation config
    map/           # ParkingMap, MapPicker, HeatmapLayer, mapConfig
    parking/       # ZoneCard, ZoneDetail, Badges, CheckInPanel, FilterBar
    verification/  # Admin verification review forms
  pages/
    guest/         # ExplorePage
    public/        # AuthPages, LanePages (/lane/:id, /q/:token), PrivacyPage, StatusPages
    driver/        # DriverPages, ScanPage, ProfilePage, NotificationsPage
    contributor/   # ContributorPages (dashboard, suggest lane, submission detail)
    lane-partner/  # PartnerPages (dashboard, claim lane)
    admin/         # AdminDashboardPage, VerificationPages, AdminPages, QrPage, HeatmapMap
  services/        # supabaseClient, api, authService, parkingService, contributorService, adminService
  utils/           # legal, trust, recommend, distance, antiSpam, validation, permissions, errorHandler, format, url
  i18n/            # en.json, hi.json, mr.json
supabase/          # schema.sql, functions.sql, rls.sql, storage.sql, seed.sql, demo_accounts.sql, bootstrap_admin.sql
tests/             # unit/, integration/, e2e/, db/
docs/              # SETUP_GUIDE.md, USER_GUIDE.md, ADMIN_GUIDE.md, SECURITY.md, FORM_VALIDATION.md, QA_CHECKLIST.md
```

---

## 5. Useful Commands

```powershell
npm install          # Install dependencies
npm run dev          # Start dev server (http://localhost:5173)
npm run build        # Production build
npm test             # Run unit, integration, and Postgres (PGlite) security tests
npm run test:e2e     # Run Playwright E2E tests
npm run lint         # Run ESLint (0 warnings allowed)
npm run verify       # Full check: lint + i18n + test + build + secret scan
```
