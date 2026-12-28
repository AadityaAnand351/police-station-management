# PCIMS: Police Case & Investigation Management System

A web application that helps a police station assign cases, follow investigations and keep a record of
supervision, and gives senior officers a read-only view of the cases in their jurisdiction.

> ## Project status: working prototype
>
> * **Ready to demonstrate.** The features described here are built and working end to end, from sign-in
>   to case review.
> * **Entirely a prototype.** It is not an official police system and must not be used for real cases,
>   real people or operational work.
> * **Synthetic data only.** Every officer, police station, case, document, phone number, Belt Number and
>   PIS Number is invented.
> * **Under active development.** The application is being updated and will continue to be. Features,
>   screens and the data structure may change.
>
> Case records in PCIMS are internal tracking entries. They are **not FIRs**, and creating one does not
> register an FIR.

## Contents

1. [Why this application is needed](#1-why-this-application-is-needed)
2. [What it does](#2-what-it-does)
3. [Who uses it](#3-who-uses-it)
4. [How a case moves through the system](#4-how-a-case-moves-through-the-system)
5. [Features](#5-features)
6. [Try the demonstration](#6-try-the-demonstration)
7. [Setup](#7-setup)
8. [Configuration](#8-configuration)
9. [How it is built](#9-how-it-is-built)
10. [Security](#10-security)
11. [Limitations](#11-limitations)
12. [Before any real use](#12-before-any-real-use)
13. [Possible next steps](#13-possible-next-steps)
14. [Testing](#14-testing)
15. [Updating an older database](#15-updating-an-older-database)
16. [Troubleshooting](#16-troubleshooting)

---

## 1. Why this application is needed

A Station House Officer (SHO) is responsible for many investigations at once, each handled by a
different Investigating Officer (IO). When the follow-up depends on registers, phone calls, messages and
meetings, simple questions become hard to answer:

| Question | Why it is hard without a shared record |
|----------|----------------------------------------|
| Which cases have no officer yet? | The information is spread over registers and people. |
| Who is handling this case, and who handled it before? | A reassignment may not leave a clear trail. |
| What has been done so far? | Progress is reported in different forms and at different times. |
| Was the instruction followed? | Verbal instructions leave nothing to check against. |
| Which cases have gone quiet? | Nobody notices the absence of an update. |
| How is work shared between officers? | Counting it by hand is slow and soon out of date. |

Senior officers have the same problem at a larger scale. An Assistant or Deputy Commissioner usually has
to ask each station for its position.

PCIMS explores one answer: a single record per case, with a named officer, dated progress reports,
written instructions with responses, and a history that builds itself as people work.

This is the design reasoning behind the prototype. It is not based on a field study, and the benefits
have not been measured in a working police station.

### What it is not

PCIMS is about supervising an investigation after a case is known to the station. It does not register
FIRs, manage evidence or replace CCTNS or any other official system, and it is not connected to one.

## 2. What it does

* Gives each case one record with its particulars, officers, reports, instructions and documents.
* Lets the SHO assign and reassign cases to the station's own IOs, with the current workload in view.
* Lets the IO submit dated progress reports that cannot be edited afterwards.
* Lets the SHO accept a report, ask for further action, or issue an instruction with a due date.
* Shows waiting work: unassigned cases, unreviewed reports, open instructions and cases without recent
  progress.
* Records who did what and when, and shows it as the timeline of the case.
* Gives ACPs and DCPs an overview with drill-down from district to a single case, without edit rights.

### Example uses

* **Morning review at a station.** The SHO opens the dashboard, assigns new cases, reviews the reports
  that came in, and writes instructions for cases that need attention.
* **Officer transfer or leave.** A case is reassigned. Open instructions move to the new IO, who sees the
  complete history.
* **Subdivision or district review.** The ACP or DCP compares stations and opens the cases that have had
  no progress report for 15 days.
* **Training and discussion.** The synthetic data makes it possible to show and discuss the workflow
  without touching real records.

## 3. Who uses it

| Role | Sees | Can do |
|------|------|--------|
| **Investigating Officer (IO)** | Only the cases assigned to them | Submit progress reports, upload documents, respond to instructions, mark a case Under Investigation or Awaiting Review |
| **Station House Officer (SHO)** | All cases of their own police station | Create and edit cases, assign and reassign IOs, review reports, issue and close instructions, add comments, upload documents, set the status |
| **Assistant Commissioner (ACP)** | All stations and cases of their subdivision | View only |
| **Deputy Commissioner (DCP)** | All subdivisions, stations and cases of their district | View only |

The same limits apply everywhere, including the dashboard figures and Recent Activity:

* An IO never sees the cases or activity of another IO, even at the same police station.
* Within a case, everyone who may open it sees its full history, including entries by the SHO and by
  earlier IOs.
* Access follows the assignment. When a case is reassigned, the case and its history move to the new IO,
  and the previous IO can no longer open it.

The backend enforces these limits on every request. Hiding a button in the interface is never the only
protection.

## 4. How a case moves through the system

1. The **SHO** creates a case record. It gets a number such as `0001/2026`.
2. The **SHO** assigns it to an IO of the station, with remarks.
3. The **IO** investigates and submits a progress report, with an attachment if needed.
4. The **SHO** reviews the report and either accepts it or asks for further action.
5. The **IO** responds to instructions and submits further reports. Steps 3 to 5 repeat as needed.
6. The **SHO** marks the investigation as completed or closes the case.

| Status | Meaning | Normally set by |
|--------|---------|-----------------|
| Pending Assignment | No IO yet | The system, when a case is created |
| Assigned | An IO has been named | The system, on assignment |
| Under Investigation | Work is in progress | The IO or SHO, or the system when all reports are accepted |
| Awaiting Review | A report is waiting for the SHO | The system, when a report is submitted, or the IO |
| Action Required | The SHO asked for further action | The system, on that review decision |
| Investigation Completed | Investigation finished | The SHO |
| Closed | Case closed | The SHO |

## 5. Features

**Dashboard.** Key figures, four main sections and the six latest events, all specific to the role and
read from the database.

| Role | Main sections |
|------|---------------|
| IO | My Assigned Cases, Show Pending Instructions, Recently Updated Cases, Cases Awaiting Review |
| SHO | View Station Cases, Pending Reviews, Cases Pending Assignment, Recently Updated Cases |
| ACP | View Cases, Police Stations, Recently Updated Cases, Cases Requiring Attention |
| DCP | View Cases, Subdivisions and Police Stations, Recently Updated Cases, Cases Requiring Attention |

**Case list.** Search, filters (status, category, officer, station, dates), sorting and paging.

**Case record.** Six tabs: Overview, Assigned Officers, Investigation Progress, Supervisory Reviews,
Documents and Case Timeline.

**Case numbers.** Numbers restart at `0001` for each police station and registration year (Indian time).
Two stations can therefore have the same number, so the station and district are always shown with it.

**Assignment.** The SHO picks a case, picks an officer and confirms. The previous officer, new officer,
date and remarks stay in the history.

**Supervision.** Reviews, comments and instructions with due dates and responses. Overdue instructions
are highlighted. Submitted reports keep their original content.

**Documents.** PDF, JPG, PNG, TXT, DOC and DOCX files of up to 10 MB.

**Notifications.** The IO sees open instructions. The SHO sees reports and responses that are waiting.

**Officer identification.** Each demo account has a Belt Number where the rank carries one, and a PIS
Number. The patterns below are conventions of the demo data, not rules for real personnel records.

| Demo account | PIS Number | Belt Number |
|--------------|------------|-------------|
| DCP | `12xxxxxx` | Not applicable |
| ACP | `13xxxxxx` | Not applicable |
| SHO (Inspector) | `16xxxxxx` | `D-I/xxx` |
| IO (Sub-Inspector) | `28xxxxxx` | `D/xxxx` |
| IO (Assistant Sub-Inspector) | `28xxxxxx` | `xxxx/D` or `xxxx/DAP` |

**Works on desktop and mobile** browsers.

### About the interface design

The frontend is deliberately designed to look like an internal government application: plain layouts,
restrained colours, clear tables and very little decoration. It puts familiarity and readability ahead of
visual appeal, so it may look less attractive than a commercial product. The design is not final and will
be updated based on feedback from officers.

## 6. Try the demonstration

The demo has one district, two subdivisions, six police stations, 28 officers and about 70 cases. All
accounts use the password `Demo@1234`, unless `SEED_PASSWORD` was changed before seeding.

| Role | Email | Unit |
|------|-------|------|
| IO | `io.alpha@pcims.demo` | PS Alpha |
| SHO | `sho.alpha@pcims.demo` | PS Alpha |
| ACP | `acp.north@pcims.demo` | Subdivision North |
| DCP | `dcp@pcims.demo` | Demo District |

The sign-in page lists these accounts and fills in the form for you.

<details>
<summary>Other demo accounts</summary>

Replace `<station>` with `alpha`, `bravo`, `charlie`, `delta`, `echo` or `foxtrot`:

* `sho.<station>@pcims.demo`
* `io.<station>@pcims.demo`, `io2.<station>@pcims.demo`, `io3.<station>@pcims.demo`
* `io4.alpha@pcims.demo`
* `acp.south@pcims.demo`

</details>

**A short walk-through**

1. Sign in as the **SHO**, create a case and assign it to SI Rohit Sharma.
2. Sign in as the **IO** (SI Rohit Sharma), open the case and submit a progress report.
3. Return as the **SHO**, open Pending Reviews and request additional action.
4. Return as the **IO** and respond to the instruction.
5. Sign in as the **ACP** or **DCP**, open the same case and read its timeline. No edit buttons appear.

Use two browsers, or a private window, to stay signed in as two officers at once.

## 7. Setup

### You need

* **Node.js 22.12 or later** (developed on Node 24).
* **MongoDB**, in one of three forms:
  * **Embedded:** nothing to install. It needs an internet connection the first time, to download MongoDB.
  * **Local:** [MongoDB Community Server](https://www.mongodb.com/try/download/community).
  * **MongoDB Atlas:** a hosted database. Allow your IP address under Network Access.

The commands below are for Windows PowerShell.

### Quickest start (embedded database)

In one terminal:

```powershell
cd backend
npm install
npm run dev:embedded
```

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The demo data loads on the first run and is kept in `backend/.mongo-data`.
To start afresh, stop the backend and delete that folder.

### With local MongoDB or Atlas

```powershell
cd backend
npm install
copy .env.example .env
```

Edit `.env` and set `MONGODB_URI` and `JWT_SECRET`. This prints a suitable secret:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Load the demo data and start the backend:

```powershell
npm run seed
npm run dev
```

> **Warning:** `npm run seed` deletes everything in the configured database before loading the demo data.
> Use it only on a new or disposable database.

Then start the frontend as shown above.

### Production build of the frontend

`npm run build` in `frontend` writes the files to `frontend/dist`. If the API runs on another address, set
`VITE_API_BASE` before building and add the frontend's address to `CORS_ORIGIN`. This produces an optimised
build. It does not make the application ready for operational use (see section 12).

## 8. Configuration

Settings are read from `backend/.env`. Never commit this file or share its contents.

| Setting | Default | Purpose |
|---------|---------|---------|
| `NODE_ENV` | `development` | With `production`, `JWT_SECRET` is mandatory and seeding is refused |
| `PORT` | `5000` | Port of the API |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/pcims_demo` | Database connection |
| `USE_EMBEDDED_DB` | `false` | Use the embedded database (`npm run dev:embedded` sets it) |
| `JWT_SECRET` | none | Key that signs sessions. Use a long random value |
| `JWT_EXPIRES_IN` | `8h` | Length of a session |
| `AUTH_RATE_LIMIT_MAX` | `20` | Failed sign-ins allowed per IP address in 15 minutes |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend addresses, separated by commas |
| `UPLOAD_DIR` | `uploads` | Folder for uploaded files |
| `MAX_UPLOAD_MB` | `10` | Largest upload |
| `STALE_DAYS` | `15` | Days without a report before a case needs attention |
| `SEED_PASSWORD` | `Demo@1234` | Password given to the demo accounts |

The frontend has one setting, `VITE_API_BASE` (default `/api`), in `frontend/.env`.

## 9. How it is built

| Part | Technology |
|------|------------|
| Frontend | React 19, Vite, Tailwind CSS 4, React Router 7, Axios, Lucide icons |
| Backend | Node.js, Express 5, Mongoose |
| Database | MongoDB |
| Security | JSON Web Tokens, bcrypt, Helmet, rate limiting, input validation |
| Tests | Node's test runner with an in-memory MongoDB |

```
policeapp/
├── backend/
│   ├── src/config        settings and database connection
│   ├── src/middleware    sign-in, roles, jurisdiction, validation, uploads, errors
│   ├── src/migrations    updates for databases from earlier versions
│   ├── src/models        data structure
│   ├── src/routes        API
│   ├── src/seed          synthetic demo data
│   ├── src/services      figures for dashboards and stations
│   └── tests
└── frontend/
    ├── src/components    ui (shared controls), layout, dashboard, cases, officers
    ├── src/pages         one file per page, case tabs in pages/cases/tabs
    ├── src/lib           formatting and data loading
    └── src/index.css     colours, spacing and form controls
```

**API**, all under `/api`:

| Path | Content |
|------|---------|
| `/auth` | Sign in, sign out, current user, change password |
| `/dashboard` | Figures and recent activity for the role |
| `/cases` | Cases, assignment, status, progress reports, reviews, instructions, documents, timeline |
| `/work` | Officers, instructions, assignment history, notifications |
| `/org` | Subdivisions and police stations |
| `/analytics` | Figures used by the review and station pages |
| `/health` | Simple check that the API is running |

**Data.** The main collections are users, districts, subdivisions, police stations, cases, case
assignments, progress reports, supervisory instructions, documents and audit logs. A small `counters`
collection issues case numbers. Each case stores its station, subdivision and district, so access can be
checked in the same query that reads it. A `priority` field remains in stored cases from an earlier
version but is no longer used on screen.

## 10. Security

* Passwords are stored as bcrypt hashes. There is no public registration.
* Sessions expire, and signing out ends every session of that user on the server.
* Repeated failed sign-ins are blocked for a time.
* Every query is limited to the user's jurisdiction. Changing a web address or a request parameter can
  narrow the results but never widen them.
* ACP and DCP accounts are refused every change to case data.
* An IO can only be given cases of their own station, and only by that station's SHO.
* Uploads are limited by type and size, stored under random names, and served only to users who may see
  the case.
* Sign-ins, refused access and changes to cases are written to an audit log.
* Belt and PIS Numbers are for display only. They play no part in sign-in or permissions.

These are sensible measures for a prototype. The application has not had an independent security audit or
penetration test.

## 11. Limitations

**Scope**

* No connection to CCTNS or any other official system, and no FIR registration.
* No evidence management. Documents have no digital signature, file fingerprint or chain of custody.
* One IO per case at a time. A case cannot be moved to another police station.
* A fixed list of ten case categories.
* No printing or export of reports.
* Notifications appear only inside the application, not by email or SMS.

**Administration**

* No screens to add, transfer or disable officers, or to change stations. Accounts come from the demo data.
* No password reset for someone who has forgotten the password, and no two-step sign-in.

**Technical**

* Uploaded files stay on the disk of the API server and are not scanned for viruses.
* The session token is kept in the browser's local storage. A real deployment should use a safer method,
  such as HttpOnly cookies.
* The audit log is in the same database as everything else. It is not protected against someone with
  direct database access.
* The sign-in page shows the demo accounts and their password. Do not put it on the public internet with
  anything but synthetic data.
* Backups, monitoring and recovery are not included.
* Performance has only been tried with demo-sized data.
* The interface is in English only, and there has been no formal accessibility review.
* The interface has no automated tests. It has been checked by hand.

## 12. Before any real use

PCIMS would need, at the least:

1. Approval by the competent authority and agreement on its role beside official systems.
2. A review of legal, evidence, privacy and record-keeping requirements.
3. An independent security audit, and removal of the demo accounts and demo sign-in panel.
4. Official identity and account management, with two-step sign-in.
5. Approved hosting with encryption, backups, monitoring and secure file storage.
6. Tests with realistic volumes, and a trial with the officers who would use it.

## 13. Possible next steps

The prototype will continue to be updated. These are ideas, not commitments, and feedback from
demonstrations will influence what comes first:

* Changes to the interface design and workflow, based on feedback from officers
* Screens to manage officers, transfers and stations
* Hindi and other Indian languages
* Printable case summaries and exports
* Email or SMS reminders for due dates
* Password reset and two-step sign-in
* Secure file storage with virus scanning
* Automated tests of the interface and an accessibility review

## 14. Testing

```powershell
cd backend
npm test
```

The 50 automated tests use temporary databases and do not touch your data. They cover:

* what each role can see and change, including attempts to reach records outside the jurisdiction
* assignment, progress reports, instructions, reviews and uploads
* sign-in, sign-out and rate limiting
* case numbering, including cases created at the same moment
* dashboard figures and recent activity
* officer numbers and the database updates in section 15

## 15. Updating an older database

These steps are only for databases created by an earlier version. The embedded database updates itself, and
a newly seeded database needs nothing.

Stop the backend and make a backup, then preview the changes from the `backend` folder:

```powershell
npm run migrate:case-refs -- --dry-run
npm run migrate:officer-ids -- --dry-run
```

Apply them:

```powershell
npm run migrate:case-refs
npm run migrate:officer-ids
```

* `migrate:case-refs` changes case numbers from `INT/ALP/2026/0001` to `0001/2026`. It stops before writing
  anything if two cases at one station would get the same number.
* `migrate:officer-ids` adds missing Belt and PIS Numbers to `@pcims.demo` accounts only.

Both keep all existing records and can be run again safely.

## 16. Troubleshooting

| Problem | What to do |
|---------|------------|
| The backend cannot reach MongoDB | Start MongoDB, check `MONGODB_URI`, or use `npm run dev:embedded`. For Atlas, allow your IP address. |
| Sign-in fails for every demo account | Load the demo data, and check whether `SEED_PASSWORD` was changed. |
| "Too many sign-in attempts" | Wait 15 minutes, or restart the backend. |
| Old case numbers appear, or a new case is refused with a migration message | Run `migrate:case-refs` (section 15). |
| "Not recorded" appears for Belt or PIS Numbers | Run `migrate:officer-ids` (section 15). |
| A demo attachment is no longer available | Loading the demo data again replaces the sample files. A second database that shares the same `uploads` folder loses its samples. |

---

**Disclaimer.** PCIMS is an independent prototype for demonstration. It is not affiliated with, endorsed by
or connected to any police force or government department. Any resemblance to real people, cases or
identification numbers is coincidental.
