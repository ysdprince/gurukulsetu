# GurukulSetu (गुरुकुल सेतु)

**Tagline:** *Seekho. Badho. Safal Bano.*

GurukulSetu is a private, multi-platform Learning Management System (LMS) engineered with separate Student and Admin portals connected to a centralized REST API and PostgreSQL database. Course access is strictly invite-and-assign: newly registered students see zero courses until an administrator manually grants access to their permanent GurukulSetu username.

---

## Project Features

- **Strict Private Course Visibility:** No public course catalog, prices, or purchasing flows. Course access is enforced server-side via `course_access`, `platform_courses`, and `courses.status = 'published'`.
- **Permanent Unique Student Usernames:** Automatically generated on registration (`rahul.gurukulsetu`, `rahul.gurukulsetu01`, `rahul.gurukulsetu02`) with PostgreSQL `UNIQUE` constraints and concurrency-safe retries.
- **One-Device Login Security:** Logging in rotates `users.session_version` and invalidates prior active sessions globally across all student portals.
- **Structured Curriculum & Media Players:** Sections, nested folders, video player (speed control, timestamp resume, auto-saved progress, optional full-watch requirement), integrated PDF.js viewer (admin-controlled download toggle, explicit completion), text lessons, assignments, and drag-and-drop ordering.
- **A4 Landscape PDF Certificates & QR Verification:** Cryptographic Certificate IDs, dynamically generated QR codes, high-resolution A4 landscape PDFs (`pdfkit`), public verification endpoint (`/verify/:certId`), and admin revocation with scan logs.
- **Multi-Platform Architecture:** Manage multiple independent student portals (`learn.gurukulsetu.com`, `academy.gurukulsetu.com`, etc.) from one Admin portal (`admin.gurukulsetu.com`).
- **Simple Admin Portal:** Streamlined dashboard, 3-tab course workspace, single thumbnail upload, presigned S3 / chunked video uploads, student management, and bulk CSV access assignment.

---

## Technology Stack

- **Frontends (`apps/student`, `apps/admin`):** React 19, TypeScript, Vite 6, Tailwind CSS v4, React Router, Lucide Icons, PDF.js (`apps/student`)
- **Backend (`backend`):** Node.js, Express, TypeScript, Zod, bcryptjs, Multer, Nodemailer, PDFKit, QRCode, AWS SDK v3 (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`)
- **Database:** PostgreSQL (`pg` in production; optional `@electric-sql/pglite` for zero-config local development/testing)
- **Storage:** S3-compatible object storage (AWS S3, Cloudflare R2, MinIO) with presigned URLs (plus local HMAC-signed range streaming for development)

---

## Project Architecture & Folder Structure

```text
gurukulsetu/
├── packages/
│   └── shared/                 # Shared TypeScript interfaces, branding & validation
├── backend/                    # Central REST API (api.gurukulsetu.com)
│   ├── api/index.ts            # Vercel Serverless Function adapter
│   ├── vercel.json             # Vercel routing & build config for backend
│   ├── migrations/             # PostgreSQL SQL migrations
│   ├── scripts/                # migrate.ts & seed.ts
│   └── src/
│       ├── config/             # Environment loader
│       ├── db/                 # PostgreSQL pool / PGlite adapter & migrator
│       ├── middleware/         # Cookie auth, one-device enforcement, platform resolution
│       ├── routes/             # public, auth, student, storage, adminAuth, admin, adminUploads
│       ├── services/           # storage (S3 + local), email, username, progress, certificate
│       └── tests/              # Vitest + Supertest end-to-end integration tests
├── apps/
│   ├── student/                # Student Portal (learn.gurukulsetu.com)
│   │   ├── public/             # Favicons, PWA manifest & SVG/PNG brand logos
│   │   └── vercel.json         # Vercel SPA config
│   └── admin/                  # Admin Portal (admin.gurukulsetu.com)
│       ├── public/             # Favicons, PWA manifest & SVG/PNG brand logos
│       └── vercel.json         # Vercel SPA config
├── scripts/
│   └── generate-brand-assets.mjs
├── docker-compose.yml          # Local PostgreSQL 16 + MinIO S3
├── .gitignore
└── package.json                # npm workspaces root
```

---

## Local Installation & Development

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy the `.env.example` templates and set your local values (never commit `.env` files):
- `backend/.env.example` → `backend/.env`
- `apps/student/.env.example` → `apps/student/.env`
- `apps/admin/.env.example` → `apps/admin/.env`

### 3. Database Setup & Migrations
Start PostgreSQL (for example with Docker) or set `DB_DRIVER=pglite` in `backend/.env` for local embedded PostgreSQL:
```bash
docker compose up -d postgres minio
npm run migrate
npm run seed   # Optional: creates 1 sample course and 1 demo student
```

### 4. Development Commands
```bash
npm run dev:backend   # http://localhost:4000
npm run dev:student   # http://localhost:5173
npm run dev:admin     # http://localhost:5174
```

### 5. Build & Test
```bash
npm run build         # Builds shared, backend, student, and admin
npm test              # Runs full Vitest + Supertest integration suite
```

---

## GitHub Setup

```bash
git init
git branch -M main
git remote add origin https://github.com/ysdprince/gurukulsetu.git
git add .
git commit -m "Initial commit - GurukulSetu LMS"
git push -u origin main
```

---

## Vercel Deployment Guide

GurukulSetu deploys as **three separate Vercel projects** from the same GitHub repository (`ysdprince/gurukulsetu`, branch `main`):

| Project | Root Directory | Domain | Vercel Config |
| --- | --- | --- | --- |
| **GurukulSetu Student** | `apps/student` | `learn.gurukulsetu.com` | `apps/student/vercel.json` |
| **GurukulSetu Admin** | `apps/admin` | `admin.gurukulsetu.com` | `apps/admin/vercel.json` |
| **GurukulSetu API** | `backend` | `api.gurukulsetu.com` | `backend/vercel.json` + `backend/api/index.ts` |

### Production Environment Variables

#### 1. Backend Project (`backend` → `api.gurukulsetu.com`)
- `NODE_ENV=production`
- `API_BASE_URL=https://api.gurukulsetu.com`
- `DB_DRIVER=pg`
- `DATABASE_URL=<hosted PostgreSQL URL from Neon / Supabase / RDS / Railway>`
- `DATABASE_SSL=true`
- `SESSION_SECRET=<64-char random hex>`
- `SIGNED_URL_SECRET=<64-char random hex>`
- `COOKIE_DOMAIN=.gurukulsetu.com`
- `COOKIE_SAME_SITE=lax`
- `SECURE_COOKIES=true`
- `ADMIN_INITIAL_USERNAME=<your initial admin username>`
- `ADMIN_INITIAL_PASSWORD=<strong initial password>`
- `ADMIN_APP_URL=https://admin.gurukulsetu.com`
- `STUDENT_APP_URL=https://learn.gurukulsetu.com`
- `PUBLIC_VERIFY_BASE_URL=https://learn.gurukulsetu.com`
- `STORAGE_DRIVER=s3`
- `S3_BUCKET=<bucket-name>`
- `S3_REGION=<region>`
- `S3_ENDPOINT=<S3 or Cloudflare R2 endpoint if non-AWS>`
- `S3_ACCESS_KEY_ID=<access-key>`
- `S3_SECRET_ACCESS_KEY=<secret-key>`
- `EMAIL_DRIVER=smtp` (plus `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`)

> **Important Backend Hosting Notes:**
> - Vercel serverless functions have an ephemeral filesystem and a 4.5 MB request payload limit. You **must** use hosted PostgreSQL (`DB_DRIVER=pg`) and external S3-compatible object storage (`STORAGE_DRIVER=s3`, with bucket CORS configured to allow `PUT` from `https://admin.gurukulsetu.com`).
> - Run database migrations (`DATABASE_URL="..." npm run migrate`) once against your hosted PostgreSQL database before first production traffic.
> - If you prefer persistent server processes without serverless cold starts or timeouts, deploy `backend/` to Railway, Render, Fly.io, or a VPS using `npm run build && npm start` and point `api.gurukulsetu.com` there.

#### 2. Student Project (`apps/student` → `learn.gurukulsetu.com`)
- `VITE_API_URL=https://api.gurukulsetu.com`
- `VITE_PLATFORM_ID=learn-gurukulsetu`
- `VITE_PLATFORM_NAME=GurukulSetu Learning`

#### 3. Admin Project (`apps/admin` → `admin.gurukulsetu.com`)
- `VITE_API_URL=https://api.gurukulsetu.com`

---

## Domain & Multi-Portal Configuration

1. Attach `learn.gurukulsetu.com`, `admin.gurukulsetu.com`, and `api.gurukulsetu.com` in their respective Vercel Project **Settings → Domains** screens and add the exact DNS records (`CNAME` / `A`) displayed by Vercel at your domain registrar.
2. Because all three subdomains share `.gurukulsetu.com`, setting `COOKIE_DOMAIN=.gurukulsetu.com` and `SECURE_COOKIES=true` allows HTTP-only session cookies to authenticate cleanly across portals.
3. In **Admin → Platforms**, register production domains (`learn.gurukulsetu.com`, and any future portals like `academy.gurukulsetu.com`) so CORS and multi-tenant course visibility authorize automatically.

---

## Security Notes

- Never commit `.env` files, database credentials, `SESSION_SECRET`, SMTP passwords, or storage keys.
- All passwords are hashed with `bcryptjs`; initial administrator login enforces an immediate password change (`must_change_password = TRUE`).
- All student and admin APIs enforce server-side session validation, role isolation, and course access authorization.
