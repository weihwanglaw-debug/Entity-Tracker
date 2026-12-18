# Company Tracking System: Requirements, Structure and Plan

**Review baseline — 18 December 2026.** Phase 1 steps A, B and C are implemented through `3da71e2`. Start with the [decision register](#decision-register) and [delivery scope](#delivery-scope). The functional catalogue includes future work. A requirement or prototype alone does not establish that a feature has shipped.

Items marked **(Assumption)** need confirmation.

---

## Decision register

Approved entries supersede earlier proposals and conflicting prototype details. Approval records a product choice and does not certify production readiness. Review implementation gaps and remaining risks separately.

| ID | Status | Current decision and scope |
|---|---|---|
| DEC-001 | Approved | React, TypeScript and Vite use a generated client for the ASP.NET Core 10 REST API under `/api/v1`. Npgsql connects to PostgreSQL 18. Version every schema change. |
| DEC-002 | Approved | Email and password sign-in. Administrators set initial passwords. The configured range is 6–128 characters with no composition rules. This replaces the proposed 15-character minimum. |
| DEC-003 | Approved | System administrators can reset another active user from the list or profile after confirmation. Use the shared password configured in Master setup and email it to that user. No shared password ships with the project. |
| DEC-004 | Approved | Successful resets invalidate existing sessions. The email recommends changing the password under My account. There is no forced change or automatic expiry of the shared password. This supersedes the earlier mandatory change. |
| DEC-005 | Approved | SMTP is limited to password resets and confirmed test messages to the signed-in administrator. Technical settings belong in ignored local JSON. Sender details and application URL remain in Master setup. Business reminder delivery is deferred. |
| DEC-006 | Approved | Use separate Users and roles, Master setup and Master lists entries for System administrators. Use the signed-in name in the header for My account. See NV-01–NV-04. |
| DEC-007 | Approved | The system name, optional company name and raster logo are configurable. Public branding supplies the sign-in page. Private settings stay administrator-only. |
| DEC-008 | Approved | Extend the shared stylesheet for responsive navigation, centred authentication, header and footer. Use Lucide icons and design tokens. |
| DEC-009 | Approved | Reuse shared message dialogs. On leaving a changed record offer Keep editing or Discard. Explicit Cancel discards directly. Browser exits use the native warning. |
| DEC-010 | Approved | Document types support multiple categories, alphabetical display and category filtering. Remove the separate group. Certificate of Incorporation follows ordinary active status. |
| DEC-011 | Pending review | Separate fictional sample data from production provisioning. The current migration runner still loads samples automatically. No production opt-out has been implemented. |

See the [project README](../README.md) for security controls, risks and commit history. When a decision changes, update this register and affected requirements together.

## 1. Purpose and Background

### 1.1 Problem
Organizations with many legal entities across several countries keep entity information in scattered Excel files, emails and shared folders. This causes missed deadlines, penalties, unclear ownership and officer records, slow responses to auditors and banks, and key-person risk.

### 1.2 Purpose
A central system that is the **single source of truth for every company in the organization**, with **proactive alerts** for deadlines and renewals, **controlled access** per user, and **document storage** as evidence.

### 1.3 Goals
| # | Goal |
|---|---|
| G1 | One reliable, up-to-date record per company, with history |
| G2 | No missed compliance deadlines or renewals |
| G3 | Fast retrieval of records and documents for audit, banks and due diligence |
| G4 | Users only see what they are authorized to see |
| G5 | Support multiple countries and jurisdictions |
| G6 | Reduce manual data entry over time (AI, later phase) |

### 1.4 Out of Scope (initial) **(Assumption)**
- Statutory e-filing directly to government portals
- Full accounting or bookkeeping
- Automated legal advice on filing requirements

### 1.5 Initial Jurisdictions
Singapore, Hong Kong, Malaysia, Indonesia, China, and others (list not yet confirmed). Obligations per country are to be configured by admins and reviewed by the compliance team before use. Cross-border data rules differ by country (see section 5).

---

## 2. Users and Roles

| Role | Typical user | Main needs |
|---|---|---|
| System Admin | IT / project lead | Configure users, roles and access, master lists |
| Compliance / Corporate Secretary | Company secretarial team | Maintain records, track filings, manage documents |
| Finance / Tax | Finance team | Financial year end, AFS/UFS, tax filings, tax residency |
| Legal | Legal team | Agreements, resolutions, loans, bank facilities |
| Management | Executives | Group structure, status overview, reports |
| Reviewer | Internal audit, other internal reviewers | Access to assigned companies and categories (no read-only level at this stage) |

**Internal users only (confirmed).** External adviser access is not needed initially.

---

## 3. Functional Requirements

Priority: **M** = Must, **S** = Should, **C** = Could.

### 3.1 Company Master Data
| ID | Requirement | Pri |
|---|---|---|
| CM-01 | Create, edit and view a company record | M |
| CM-02 | Fields: company name, registration number, country of incorporation, date of incorporation | M |
| CM-03 | Status with effective date (e.g. Active, Dormant, In liquidation, Struck off) and status history | M |
| CM-04 | Nature of business using industry classification (SSIC for Singapore; configurable scheme per country) | M |
| CM-05 | Certificate of Incorporation: number and attached document (separate from the Certificate of Incumbency, see DR-06) | M |
| CM-06 | Financial year end per company | M |
| CM-07 | Registered address, entity type, reporting currency | S |
| CM-08 | Group structure link (parent, subsidiary, branch) | S |
| CM-09 | Search and filter by name, country, status, entity type | M |
| CM-10 | Person in charge (head of company): a name kept for record only, not linked to a user | M |

### 3.2 Shareholders
| ID | Requirement | Pri |
|---|---|---|
| SH-01 | Record shareholder name, percentage held, share class and number of shares | M |
| SH-02 | Start date and end date per shareholding, with full history | M |
| SH-03 | Shareholder is an individual (name) or a company. A company shareholder is always chosen from the companies in the system, so it must be added there first | M |
| SH-04 | Holdings check (warning if active holdings do not total 100%): on hold until the basis is agreed, because a company can have several share classes. Not final | S |
| SH-05 | Structure chart for one selected company, built automatically from shareholdings. It shows every company connected to it, above and below, directly or through other companies. Only companies get a box; each box lists its shareholders with the share held. Individuals appear inside the box, not as boxes; a company shareholder is joined by a line to its own box | M |
| SH-08 | Companies with no link to the selected company are not shown. If the company has no links, only its own box is shown | M |
| SH-06 | The selected company's box is shown in a different colour, and a company in the chart can be clicked to open it. The chart is part of the company Overview tab; there is no separate Structure tab and no side explanation | M |
| SH-07 | Warn about circular ownership | S |

### 3.3 Directors and Officers
| ID | Requirement | Pri |
|---|---|---|
| DR-01 | Record director name, start date, end date, with history | M |
| DR-02 | Company Secretary: name and contact person | M |
| DR-03 | Registered Agent: name and contact person | M |
| DR-04 | Contact details (email, phone) for officers and agents | S |
| DR-05 | Alert when a term ends or an appointment is missing (e.g. no active secretary) | S |
| DR-06 | Certificate of Incumbency (**COI**): issue date, issuing registered agent, attached document. It certifies current directors and shareholders, so track the latest version and alert when it is older than a freshness period that admins can configure (per jurisdiction or per counterparty type) | M |

### 3.4 Agreements
Agreements are handled as a document type (Agreements, Contracts), not as a separate area with their own fields.

| ID | Requirement | Pri |
|---|---|---|
| AG-01 | Agreements, including shareholder loans and bank facilities, are uploaded as documents of type Agreement or Contract, with the company and categories | M |
| AG-02 | Reminders such as maturity, renewal or payment dates are defined on the document (see DC-12) | M |
| AG-03 | A task can be created from a document, or created in the Compliance tracker and linked to a document (see DC-13) | M |
| AG-04 | The company page lists its agreements through the Documents tab filtered by type | M |

### 3.5 Governance
| ID | Requirement | Pri |
|---|---|---|
| GV-01 | Board Resolutions (BR) register with date, subject, signatories | M |
| GV-02 | BR type: **physical** (meeting) or **in writing** (circular) | M |
| GV-03 | AGM and EGM records: date, notice, minutes, attendees | M |
| GV-04 | AGM due-date tracking based on financial year end and jurisdiction | M |
| GV-05 | Link resolutions to related items (agreements, appointments) | S |
| GV-06 | Resolution templates | C |

### 3.6 Compliance and Regulatory
| ID | Requirement | Pri |
|---|---|---|
| CP-01 | Economic Substance Notification (**ESN**) tracking | M |
| CP-02 | Economic Substance Return (**ESR**) tracking | M |
| CP-03 | Management accounts tracking | S |
| CP-04 | Audited / Unaudited Financial Statements (**AFS / UFS**) tracking | M |
| CP-05 | Tax filing tracking (type, period, due date, filed date, reference) | M |
| CP-06 | Tax residency, with Letter of Residency (**LOR**) and Certification of (Tax) Residency (**COR**), issue and expiry dates | M |
| CP-07 | Each obligation has: due date, status, categories, created by, attachments | M |
| CP-08 | Task status is chosen by users. The status values are still being agreed and are not final; the screens show sample values (Pending, In progress, Filed, Closed). Overdue, Due soon and Escalated are flags worked out automatically from dates and rules. Once the values are agreed, define which status closes a task, stops reminders and triggers the recurring-task prompt | M |
| CP-09 | Due dates and reminders come from the task: first due date typed by the user, frequency and reminder type (section 3.12) | M |

### 3.7 Alerts and Notifications
| ID | Requirement | Pri |
|---|---|---|
| AL-01 | Warning alerts before deadlines and renewals | M |
| AL-02 | Alert sources: ESN, ESR, AGM, AFS/UFS, tax filing, LOR/COR expiry, COI (incumbency) refresh, agreement maturity, officer term end, document expiry | M |
| AL-03 | Reminder schedule comes from the reminder type chosen on the task: steps counted from the due date (for example from 60 days before, repeat every 14 days; from 3 days before, every day) | M |
| AL-04 | Overdue handling: reminders continue (for example every day) and after a set number of days the task is escalated to a chosen role and flagged Escalated | M |
| AL-05 | Delivery by email and in-app notification | M |
| AL-06 | Recipients are the roles and extra email addresses chosen on the task. Role members are checked for company and category access each time an email is sent. Escalation goes to the escalation roles chosen on the task | M |
| AL-07 | Reminder types are shared by all companies, so changing one changes them all | M |
| AL-08 | Acknowledge an alert, with a log. There is no snooze | S |
| AL-09 | Alert dashboard: upcoming, due soon, overdue | M |
| AL-10 | Calendar export (iCal) | C |

Alerts use fixed, auditable rules, not AI.

### 3.8 Documents
| ID | Requirement | Pri |
|---|---|---|
| DC-01 | Upload documents to any record | M |
| DC-02 | Document type chosen from the document types master (section 3.8.1) | M |
| DC-03 | Version history | M |
| DC-04 | Expiry date on documents, feeding alerts | M |
| DC-05 | Access control per document | M |
| DC-06 | View and download log | S |
| DC-07 | File size and format limits, virus scanning | M |
| DC-08 | Encrypted storage | M |
| DC-10 | Extract text from uploaded files (including OCR for scans) so they can be indexed later | S |
| DC-11 | A document must have at least one category. When uploading, the user can select only categories they can manage for that company; categories can be suggested from the document type | M |
| DC-12 | Reminders can be added on a document: label, date, reminder type. The expiry date is one such reminder. Each reminder becomes a task with the document's categories | M |
| DC-13 | From a document, Add task creates a task linked to it; the document page lists its linked tasks | M |
| DC-14 | When linking a document to a task, the list shows documents of the task's company that share at least one category with the task and that the user can access | M |
| DC-15 | A task's access does not grant access to its linked documents. Each document's own access is checked when it is viewed or downloaded; a linked document the user cannot access is shown as "A linked document you cannot access" | M |
| DC-09 | Documents are uploaded into the system (confirmed). Linking to an external store is not required | C |

### 3.9 Reports
| ID | Requirement | Pri |
|---|---|---|
| RP-01 | Upcoming and overdue deadlines across companies | M |
| RP-02 | Filing status by company, country, entity type | M |
| RP-03 | Directors and officers register | M |
| RP-04 | Shareholder register and ownership structure | M |
| RP-05 | Agreements due for maturity or renewal | M |
| RP-06 | Documents missing or expiring | S |
| RP-07 | Export to Excel and PDF | M |
| RP-08 | Saved and scheduled reports | C |

### 3.10 Access Rights
Access is role-based. A role holds access blocks that pair companies with categories. System administration is separate from company and category access.

| ID | Requirement | Pri |
|---|---|---|
| AR-01 | Admins create roles. A role has one or more access blocks | M |
| AR-02 | Each block specifies: one or more companies, or All companies; one or more categories, or All categories; and a "Can edit company profile" toggle | M |
| AR-03 | "All companies" includes companies added in the future, and "All categories" includes categories added in the future. The role screen states this | M |
| AR-04 | Company and category are paired within a block. A category granted for one company never applies to another company. Access from several blocks and roles is combined | M |
| AR-05 | Having a category on a company means the user can view and edit the tasks and documents of that company in that category. There are no separate View and Edit levels and no read-only level (accepted for now) | M |
| AR-06 | An item with several categories is open to a user who has the item's company and any one of its categories. The person who categorises the item is responsible for that choice, and the screens say who can see the item | M |
| AR-07 | Everyone with a block for a company can view its profile. The toggle controls editing of the company profile: details, risk, banking, service providers, shareholders, directors, beneficial owners, relationships, assets and corporate secretarial records (the scope for assets and corporate secretarial records is to be confirmed). Without the toggle a user can still create and update tasks and upload documents in their categories | M |
| AR-08 | Users are added to one or more roles; a user's access is the combination of their roles | M |
| AR-09 | Duplicate role | S |
| AR-10 | Reports, search, the dashboard, alerts and AI features respect the same access | M |
| AR-11 | When creating a task, the user sees only the categories they can manage for the selected company; when uploading a document, likewise | M |
| AR-12 | Removing a user from a role or block takes effect immediately: the user loses visibility of tasks, documents and alerts, and stops receiving role-based emails. Changes to roles are logged | M |
| AR-13 | Single sign-on and multi-factor authentication remain future objectives. Current sign-in uses email and password under DEC-002–DEC-005 | S |
| AR-14 | Users module: list of users with their roles and status (Active, Disabled, No role); create, edit and disable users | M |
| AR-15 | A user is attached to one or more roles from the user page; the page shows a read-only summary of the companies, categories and profile editing the user has, and which role gives it | M |
| AR-16 | Roles module: a list of roles and a role detail page with Access, Users and History tabs | M |
| AR-17 | A role with users cannot be deleted until it is empty | S |
| AR-18 | A user with no role sees nothing | M |
| AR-19 | The built-in System administrator has unrestricted access, including all three administration menus. The role cannot be edited or deleted. At least one active administrator able to sign in must remain. Log administrative changes. Company and category grants alone never confer administration | M |

### 3.10.1 Sample Role
| Block | Companies | Categories | Can edit company profile |
|---|---|---|---|
| 1 | Company A | All categories, including future categories | Yes |
| 2 | Company B | Finance | No |

A user with this role can manage every category, now and in the future, for Company A, and only Finance for Company B. The user cannot view or edit HR items for Company B unless another applicable role or block gives Company B with HR.

### 3.11 Audit Trail
| ID | Requirement | Pri |
|---|---|---|
| AU-01 | Log who changed what and when, with old and new values | M |
| AU-02 | Log document access | S |
| AU-03 | Audit log is read-only and exportable | M |

### 3.12 Obligations, Reminder Types and Recurring Tasks
Obligations are set up inside each company. Admins maintain two small lists: obligation types and reminder types.

| ID | Requirement | Pri |
|---|---|---|
| OB-01 | Admins maintain a list of obligation types (names only, with an optional default category), for example Annual return, AGM / EGM, Tax return, ESR, ESN, GST filing, Annual fee renewal, Licences renewal, Beneficial ownership compliance. Users can also add a custom task | M |
| OB-02 | The Add task form shows the essentials first: task type or title, company, one-time or recurring (with the frequency if recurring), due date typed by the user, categories and reminder type. It then shows a concise summary of the chosen reminder type, and a clearly separated Customise reminders section. Linked documents and notes follow | M |
| OB-03 | Reminder types are a master list managed by admins. Each has steps counted from the due date (for example from 60 days before, repeat every 14 days), overdue behavior (repeat, and escalate after a number of days) and a status. They hold timing only, with no recipients | M |
| OB-04 | Changing a reminder type updates the remaining reminders of open tasks that use it. Reminders already sent are not affected | M |
| OB-05 | The user chooses One-time or Recurring when creating a task; if recurring, the frequency (monthly, quarterly or yearly). The next task is not created automatically | M |
| OB-06 | When a recurring task is closed, the user is asked "Create the next occurrence?" with a proposed next due date that can be changed, and the choices Create next task or Close without creating | M |
| OB-07 | The next task carries forward the task information, categories and reminder settings, which the user can review and change. A next occurrence can only be created once for each task, and occurrences are linked in the task history | M |
| OB-08 | If the user closes without creating the next task, the recurring task is marked Stopped by user, with a clear message that no next task has been created and no reminders are scheduled. The company's recurring tasks list offers Create next task to start it again | M |
| OB-09 | The company's Compliance tab lists its recurring tasks with frequency, next due date, reminder type, categories, status (Active or Stopped by user) and actions (edit, stop, create next task) | M |
| OB-10 | Customise reminders: the creator selects the roles that receive reminders (required unless an extra email address is given), optional roles for escalation, and any number of extra email addresses. Addresses are validated and duplicates are rejected. There is no task owner or assignee and no individual-user recipient picker | M |
| OB-11 | The roles offered are only those with members who have access to the task's company and at least one of its categories. Access is checked again for each role member whenever an email is sent; a user whose access has been removed stops receiving emails immediately | M |
| OB-12 | Role recipients and extra email addresses receive the same email content for now (known limitation, see section 3.26) | M |
| OB-13 | Opening an email link checks the user's current access | M |
| OB-14 | Documents for each task are chosen or uploaded on each company, because they differ between companies | M |
| OB-15 | Changes to a company, categories or access do not change the roles, emails and documents already configured on existing tasks. Changed settings apply to the next task. Current access is still checked when an item is opened and when role-based emails are sent | M |
| OB-16 | A master obligation list with default settings (as requested by stakeholders) is left for later review | C |

### 3.13 Retention and Data Governance
Retention means how long records and documents must be kept before they may be deleted. Requirements differ by country and document type, so legal or compliance must confirm them.

| ID | Requirement | Pri |
|---|---|---|
| RT-01 | Retention period configurable per document type and jurisdiction | M |
| RT-02 | No automatic permanent deletion; items past retention are flagged for approved review | M |
| RT-03 | Legal hold: prevent deletion while an audit, dispute or investigation is open | S |
| RT-04 | Soft delete with restore window; permanent deletion logged | M |
| RT-05 | When a document is deleted, its extracted text and embeddings are deleted too | M |
| RT-06 | Retention report: items approaching or past retention | C |

### 3.14 Categories
| ID | Requirement | Pri |
|---|---|---|
| CT-01 | A master list of categories (for example Finance, Legal, Accounting, Compliance, Banker, HR), managed by admins | M |
| CT-02 | Documents and tasks can have one or more categories (multi-select). At least one is required, with a default if none is chosen | M |
| CT-03 | Categories can be renamed and deactivated. A category in use cannot be deleted. Deactivated categories stay on old items but cannot be chosen for new ones. No usage counts and no merge | M |
| CT-04 | Document types are a separate master list, with categories and settings (see 3.8.1) | M |
| CT-05 | Filter documents, tasks and reports by category | M |
| CT-06 | Alerts can be sent to people who have access to a task's company and category | S |
| CT-07 | Categories drive access (see 3.10), replacing the earlier module-based permissions and the restricted-items setting | M |

### 3.15 Task Status and History
Approval workflow is not part of this stage.

| ID | Requirement | Pri |
|---|---|---|
| TH-01 | Each task has a detail page where the status can be changed, with a date and optional note. The status values are not final | M |
| TH-02 | The task page shows a stage chart of the time spent in each stage, and a status history table (stage, entered, left, days, changed by, note) | M |
| TH-03 | Closing a recurring task asks whether to create the next occurrence (see OB-06). Whether a status asks for extra details (for example a filing reference) depends on the final status list | M |
| TH-04 | The task page shows its details and linked documents, and its reminder type with the recipient roles, escalation roles, extra email addresses, steps and the number of reminders sent so far. Reminders can be changed | M |
| TH-05 | Task status is shown as chevron steps with the time spent in each stage inside the step. Clicking a step moves the task to that status. The steps shown are samples | M |
| TH-06 | A task records the user who created it. There is no task owner or assignee. The history records who updated the task and when, including status changes, reminder changes and links between occurrences | M |

### 3.8.1 Document Types
| ID | Requirement | Pri |
|---|---|---|
| DT-01 | Admins manage a single alphabetical list of document types. Show Categories alongside the name, expiry settings and status. | M |
| DT-02 | Each type has categories, whether an expiry date is needed, an optional maximum age that raises an alert (for example the Certificate of Incumbency), and a status | M |
| DT-03 | A document type can have several categories. The All categories filter shows every type. Selecting one category shows each matching type once, including types that also have other categories. Combine this filter with name search and status. | M |
| DT-04 | Configure maximum age on Certificate of Incumbency. Certificate of Incorporation is an ordinary document type usable when active, with no tracking switch | M |

### 3.16 Entity Information
| ID | Requirement | Pri |
|---|---|---|
| EN-01 | Corporate information: company name, registration number, UEN, entity type, country, incorporation date, financial year end, tax reference number | M |
| EN-02 | Operational information: industry code (SSIC), reporting currency, status (active, dormant and so on) with effective date, person in charge | M |
| EN-03 | Risk information: entity risk rating, sanctions screening status with date and evidence. The system records the result; it does not do the screening | M |
| EN-04 | Banking information: bank name, account number, signatories chosen from the people list. Visible to roles with access to the company | M |
| EN-05 | Entity types: holding company, subsidiary, related company, joint venture, special purpose vehicle (SPV). Trusts, foundations and partnerships are out of scope | M |

### 3.17 People Register
| ID | Requirement | Pri |
|---|---|---|
| PR-01 | One record per individual, reused as shareholder, director and beneficial owner | M |
| PR-02 | Fields: full name, nationality, contact information, residential address, passport or NRIC, date of birth | M |
| PR-04 | The person page lists every role the person holds across companies, with dates | M |
| PR-05 | People are global: any system user can add, view and edit any person, including people linked only to companies the user cannot access. A full audit trail comes later | M |
| PR-06 | A person's roles in companies the user cannot access are shown as "Other company" | M |
| PR-07 | The person record shows who updated it last and when. A person who still holds any role cannot be deleted | M |

### 3.18 Shareholders, Directors and Beneficial Owners
| ID | Requirement | Pri |
|---|---|---|
| SO-01 | Shareholdings record shares, percentage held, voting rights %, beneficial interest %, ownership type (direct, indirect, nominee), date acquired, date ceased and transfer reference | M |
| SO-02 | Directors record capacity (for example executive, non-executive, alternate), appointment date, resignation date; personal details come from the person record | M |
| SO-03 | Beneficial owners are recorded and reviewed separately from direct shareholdings and are not assumed to be identical: person, basis (ownership or control), ownership percentage of shares, voting rights, PEP status, sanctions check status, effective date, last reviewed | M |
| SO-04 | Registers of members, directors and beneficial owners can be generated from the records | M |
| SO-05 | The shareholder register records direct shareholdings only, and the structure chart uses company shareholding links only | M |

### 3.19 Relationships
| ID | Requirement | Pri |
|---|---|---|
| RL-01 | Besides shareholding, two companies can be linked by a relationship such as joint venture or related company, with a start date. Relationships are added and edited on the Shareholders tab | M |
| RL-02 | Relationships appear on the structure chart as dashed lines | M |
| RL-03 | The structure chart shows one step out from the selected company. A company the user cannot open appears as "Other company", with other shareholders grouped as "Other shareholders", and a note says more links are not shown | M |

### 3.20 Corporate Secretarial Transactions
| ID | Requirement | Pri |
|---|---|---|
| CS-01 | Record share transfers, capital increases and dividend declarations, with date, reference and details | M |
| CS-02 | Recording a transaction updates the shareholders and registers and creates follow-up tasks for the user to confirm | M |
| CS-03 | Changes are made where the record is shown: End appointment on the Directors tab, Change on the company secretary and registered agent cards, Transfer shares and End holding on shareholder rows. Each can attach a document and offer to add a follow-up task | M |
| CS-04 | Filing history: every filed or closed obligation with date, reference and outcome | M |
| CS-05 | Board resolutions (physical or in writing), AGM and EGM records with their documents | M |
| CS-06 | A transaction can have documents (for example the transfer instrument or board resolution), chosen from existing documents or uploaded, saved with the category Corporate secretarial unless changed | M |

### 3.21 Assets
| ID | Requirement | Pri |
|---|---|---|
| AS-01 | Asset register per company: type (property, investment, other), name, identifier such as title number, acquisition date, value and currency, status (held, disposed), description | M |
| AS-02 | Documents (for example title deeds) can be linked to an asset and keep their own categories | M |

### 3.22 Service Providers
| ID | Requirement | Pri |
|---|---|---|
| SP-01 | A master list of registered agents and company secretaries (including outsourced) with jurisdiction (for example BVI, Cayman, Singapore), contact person, email, appointment date and contract expiry date | M |
| SP-02 | Companies choose their company secretary and registered agent from this list | M |
| SP-03 | Contract expiry dates raise reminders | M |

### 3.23 Closing a Task
| ID | Requirement | Pri |
|---|---|---|
| TK-01 | When the outcome is known the task is closed on the task page. Which status closes a task and stops reminders is to be defined once the status list is agreed | M |
| TK-02 | A rejected outcome does not close the task; a follow-up task is created instead | S |

### 3.24 Selection and Master List Behaviour
| ID | Requirement | Pri |
|---|---|---|
| UI-01 | Where a person must be chosen (shareholder, director, beneficial owner, signatories), the field searches by name and has Browse, which opens the People list in selection mode (same search and filters), plus Add a new person. All people in the system are listed | M |
| UI-02 | Where a document must be linked (tasks, assets, transactions), Choose or upload opens the Documents list in selection mode, filtered to the company and, for a task, to documents sharing a category with it, and allows uploading a document that is not in the system, which is then linked automatically. No dropdown lists of documents | M |
| UI-03 | Master lists (categories, obligation types, document types, service providers) are edited in place in a grid: Edit on a row, Save or Cancel, and Add creates a row at the top. Reminder types have their own detail page | M |
| UI-04 | Reminders are set up in these places: the reminder types list (admin), which holds the timing; the Add task form, which chooses a reminder type and the recipients; the task page, which shows and changes them; and documents (reminders on upload) | M |

### 3.25 Menu Structure
| ID | Requirement | Pri |
|---|---|---|
| NV-01 | Sidebar order is Dashboard, Companies, People, Compliance, Alerts, Documents, Reports, Master lists, Master setup, Users and roles. Show permitted items only. Unreleased modules are unavailable | M |
| NV-02 | Users and roles contains Users and Roles and access. Master setup groups Branding, Security and Email configuration. The header links to My account and Sign out. My account shows roles, access and Change password | M |
| NV-03 | Master lists holds the configurable lists: Obligation types, Reminder types, Categories, Document types, Service providers | M |
| NV-04 | The server enforces permissions. Only System administrators see and manage the three administration areas. Business data follows company and category grants. Accounts without roles see No access yet and Sign out | M |

### 3.26 Known Limitations at This Stage
- There is no read-only access level: anyone with a category on a company can view and edit its tasks and documents.
- Role members and extra email addresses receive the same email content, so an address outside the system sees what role members see.
- Approval workflow is out of scope. Task status values are not final.
- People records are global and editable by any system user; a full audit trail comes later.
- Existing tasks keep their configured roles, emails and documents when companies, categories or access change.

---

## 4. AI Capabilities (Later Phases)

AI is an add-on. The core system must work without it.

### 4.1 AI Model Features
| ID | Feature | Benefit | Pri |
|---|---|---|---|
| AI-01 | Document extraction: read Certificate of Incorporation, Certificate of Incumbency, agreements, LOR/COR, AFS and propose fields for human confirmation | Less data entry, dates feed alerts | S |
| AI-02 | Plain-language questions ("Which ESRs are due in 60 days?") translated to queries | No report building | S |
| AI-03 | Document and agreement summaries | Faster understanding | C |
| AI-04 | Inconsistency checks (shareholding not 100%, expired director on a resolution) | Fewer errors | C |
| AI-05 | Meaning-based search across documents, with cited passages | Faster audit and due diligence | C |

### 4.2 AI Agent Features (future, narrow workflows)
| ID | Workflow | Behavior |
|---|---|---|
| AG-A1 | New company onboarding | Read incorporation and incumbency certificates, create draft record, propose applicable obligations, list missing items |
| AG-A2 | Overdue filing follow-up | Find overdue items, draft reminders, escalate after approval |
| AG-A3 | Audit pack preparation | Collect requested documents, check currency, compile a pack |
| AG-A4 | Officer change | Propose record updates and list resulting filings |
| AG-A5 | Weekly monitoring | Scan all companies, send a summary of issues |

### 4.3 AI Rules
- Human approval is required before saving to legal records, sending external messages, or changing deadlines.
- Show the source passage for every extracted value.
- The agent acts with the access rights of the requesting user only.
- Log every AI input, output, action and human approval.
- Alerts and deadline calculations stay rule-based.
- Jurisdiction requirements come from maintained rule data, not from the model.
- Vector search is only needed for AI-05. Direction: use **pgvector inside the main PostgreSQL database**, not a separate vector product.
  - Store text chunks in a table with the embedding plus company, country and document references.
  - Apply the user's access scope as a filter in the same query as the similarity search, so restricted content never comes back (PostgreSQL row-level security can enforce this).
  - Combine keyword search (PostgreSQL full-text) with vector search, because legal text often depends on exact terms.
  - Use an embedding model that handles the languages in your documents (English, Chinese, Indonesian, Malay).
  - Choosing the embedding model is a security decision: a hosted model sends document text to a provider, a self-hosted model keeps it on your servers.
  - Build the ingestion pipeline (text extraction, chunking, embedding, re-index on update, delete on removal) when AI-05 is scheduled; no need in Phase 1.

### 4.4 AI Data Security
- Use a business AI service under a commercial agreement, not a consumer chat tool.
- Confirm in writing: no training on customer data, retention terms, processing region, subprocessors.
- Prefer deployment inside the organization's cloud boundary where possible.
- Send only what each task needs, and mask sensitive fields where practical.
- Legal, IT security and data protection teams approve the provider before go-live.
- Run a pilot with sample or low-sensitivity documents first.

---

## 5. Non-Functional Requirements

These are deployment targets. SSO, MFA and production hosting controls have not been delivered in Phase 1.

| Area | Requirement |
|---|---|
| Security | Encryption in transit and at rest, SSO/MFA, least privilege, secure document storage |
| Privacy and residency | Comply with data protection laws per country. China and Indonesia have rules on personal data and cross-border transfer, so legal must confirm where data may be hosted and whether it may be sent to an AI provider |
| Hosting | Local office server, or a provider based in Singapore (decision pending, see section 7.4). Either must support encryption, offsite backups, tested restore, patching and the chosen AI approach |
| Availability | Target agreed with users **(Assumption: business hours availability, daily backups)** |
| Backup / recovery | Daily backups at minimum, with an encrypted offsite copy, tested restores and defined retention (see section 7.5) |
| Performance | Common pages and searches respond within a few seconds at expected volume |
| Scalability | Handle growth in companies, documents and users without redesign |
| Auditability | Complete audit trail, exportable |
| Usability | Clear dashboards, bulk import, simple filtering |
| Reliability of alerts | Alerts are scheduled, retried on failure and monitored |
| Maintainability | Jurisdiction rules and alert rules configurable without code changes |
| Compatibility | Modern browsers; responsive layout |
| Retention | Document and record retention rules per jurisdiction |

---

## 6. Data Model (Conceptual)

### 6.1 Main Entities
| Entity | Key fields |
|---|---|
| Company | id, name, registration no., country, incorporation date, entity type, industry code, financial year end, currency, parent company |
| CompanyStatusHistory | company, status, effective date |
| Party | id, type (individual/company), name, contact details, linked company (if internal) |
| Shareholding | company, party, percentage, shares, class, start date, end date |
| Directorship | company, party, role, start date, end date |
| ServiceProvider | company, type (secretary/registered agent), name, contact person, start date, end date |
| Agreement | company, type, counterparty, amount, currency, rate, start, maturity, renewal, status |
| ShareholderLoan | agreement, lender (shareholding party), terms |
| BankFacility | agreement, bank, limit, utilised, covenants |
| Resolution | company, type (physical/in writing), date, subject, signatories |
| Meeting | company, type (AGM/EGM), date, notice, minutes |
| Obligation | company, type (ESN, ESR, AFS, UFS, tax, etc.), period, due date, status, owner, filed date, reference |
| TaxResidency | company, country, LOR/COR issue date, expiry date |
| IncumbencyCertificate | company, issue date, issued by (registered agent), directors and shareholders as certified, document |
| Document | id, type, linked record, version, expiry date, storage location, uploaded by |
| JurisdictionRule | country, obligation type, due-date formula, grace period, applicability |
| AlertRule | trigger type, lead times, recipients, channel, jurisdiction |
| Alert | rule, target record, due date, status, acknowledged by |
| User | id, name, email, role, status |
| Role / Permission | role, module, action |
| AccessScope | user, company/group, country, module |
| AuditLog | user, action, record, old/new values, time |
| AIActivityLog | user, feature, input reference, output reference, approved by |
| Role / AccessBlock | role, block: companies (or all), categories (or all), can edit company profile |
| ObligationType | name, default category, status |
| Task | company, task type or title, one-time or recurring, frequency, due date, reminder type, categories, recipient roles, escalation roles, extra email addresses, created by, linked documents, status, status history |
| RecurringSeries | company, task type, frequency, status (active, stopped by user), linked occurrences |
| ReminderType | name, steps (start days before due, repeat), overdue repeat, escalate after days, status. Timing only, no recipients |
| DocumentType | name, categories, expiry needed, maximum age, status |
| Person | full name, nationality, contact, address, passport or NRIC, date of birth |
| BeneficialOwner | company, person, ownership %, voting %, PEP status, sanctions check status, effective date |
| BankAccount | company, bank, account number, signatories |
| Asset | company, type, name, identifier, acquired, value, currency, status, linked documents |
| CompanyRelationship | company, other company, type (joint venture, related company), start date |
| ServiceProvider | name, type, jurisdiction, contact person, email, appointed, contract expiry |
| Transaction | company, type, date, reference, details |

### 6.2 Key Relationships
- A **Company** has many Shareholdings, Directorships, Agreements, Resolutions, Meetings, Obligations and Documents.
- A **Party** can be a Shareholder or Director in many companies, and can itself be a Company (enabling ownership chains).
- A **ShareholderLoan** links to the lending shareholder.
- An **Obligation** is generated from a **JurisdictionRule** and triggers **Alerts** through **AlertRules**.
- **Documents** attach to any record and may carry an expiry date that creates an alert.
- **AccessScope** controls what each user can see across all of the above.

---

## 7. Suggested System Structure

### 7.1 Logical Architecture
```
 Users (browser)
      |
 Web Frontend  ----  Authentication (email and password today, SSO / MFA later)
      |
 API / Application Layer
   |-- Company, Party, Agreement, Governance, Compliance modules
   |-- Access control service (role + scope checks on every request)
   |-- Alert engine (scheduler, rules, notifications)
   |-- Report service
   |-- Document service
   |-- AI service layer (later phase)
      |
 Data layer
   |-- Relational database (records, history, audit)
   |-- Document storage (encrypted)
   |-- pgvector in PostgreSQL (AI-05 only, later)
      |
 External: email service, AI provider, identity provider
```

### 7.2 Suggested Modules
1. Identity and Access
2. Company and Party Management
3. Governance (Resolutions, Meetings)
4. Agreements
5. Compliance and Obligations
6. Jurisdiction Rules
7. Alerts and Notifications
8. Documents
9. Reports and Dashboards
10. Audit
11. AI Services (later)

### 7.3 Technology
The implemented stack is recorded in DEC-001. Hosting remains open. The later design calls for a background scheduler, encrypted document storage and pgvector for future search.

### 7.4 Hosting Options (Decision Pending)

| Factor | Local office server | Singapore-based provider (cloud or hosted) |
|---|---|---|
| Upfront cost | Hardware, UPS, licences | Low, pay as you go |
| Running cost | Staff time, power, replacement | Monthly fees, grows with usage |
| Availability | Depends on office power, internet, hardware | High availability options available |
| Backup and disaster recovery | Must build offsite backups yourself | Built-in options, offsite copies |
| Security and patching | Your team's responsibility | Shared with provider |
| Remote access | Needs VPN or secure exposure | Straightforward, with SSO options |
| Email alerts | Need an email relay | Easy to integrate |
| Scaling | Buy new hardware | Adjust size on demand |
| AI features | Hosted AI needs an outbound connection; self-hosted models need powerful (GPU) hardware | Easier access to AI services, with in-region options |
| Data control | Maximum, data stays in the office | Data in Singapore under a contract with the provider |

Recommendation: a Singapore-based provider unless the organization requires data to stay on its own premises or has an IT team able to run servers, backups and security around the clock. A hybrid is possible: application in a Singapore provider, with encrypted backups also copied to the office.

Data residency check: Singapore hosting suits Singapore, Hong Kong and Malaysia entities. For China and Indonesia, legal must confirm whether hosting in Singapore is acceptable for personal data of local individuals (directors, shareholders).

### 7.5 Minimum Operating Requirements if Hosted in the Office

Plan: set up a server in the office with daily backups. Daily backups are a good start, but these items are also needed.

| Area | Requirement |
|---|---|
| Backup location | At least one encrypted copy outside the office (for fire, theft, flood), not on the same machine |
| Backup scope | Database, uploaded documents, configuration. Back up documents and database together so they stay consistent |
| Backup frequency | Daily full or incremental. Consider continuous database log archiving so a failure loses minutes of data instead of up to a day |
| Restore testing | Test a full restore regularly. An untested backup is not a backup |
| Hardware | Redundant disks (RAID), UPS, a spare plan if hardware fails. RAID does not replace backups |
| Monitoring | Alert if the server is down, disk is full, a backup failed, or the alert scheduler stopped. An outside check is needed so the team is told when the office is offline |
| Patching | Named owner and a schedule for operating system, database and application updates |
| Access | VPN or secure gateway for remote access, no direct exposure of the database, MFA for admins |
| Physical security | Locked room or cabinet, restricted access |
| Email alerts | An email relay or service so deadline alerts are delivered reliably |
| Recovery plan | Written steps, a named owner, and the longest outage the business can accept |
| Portability | Package the application so it can move later to a Singapore-based provider without a rebuild |

---

## 8. Implementation Plan

### Delivery scope

| Stage | Status | Deliverables |
|---|---|---|
| Phase 1A | Implemented | Shell, routing, shared components, authentication, database, API and tests |
| Phase 1B | Implemented | Users, roles, access blocks, membership and history, server-side access checks and a read-only company lookup. Follow-up decisions added account navigation, branding, Master setup and reset email. |
| Phase 1C | Implemented | Categories, obligation types, reminder types, document types and service providers. Provider expiry warnings appear in the list. |

**Phase 2 proposal — awaiting approval.** The proposed sequence is company profiles, a shared people register, shareholders, directors and officers, beneficial owners, relationships and an ownership chart, then banking, risk, providers, assets and corporate secretarial records. The company lookup in Phase 1 does not implement company profiles.

**Other future work.** Documents and versions, compliance tasks and reminders, business alerts and emails, dashboards, reports, exports, spreadsheet import and broader audit history remain outside Phase 1. Later numbering and scheduling are open. AI requires separate approval and security review.

### Earlier roadmap for context

The following draft recorded planning targets before the Phase 1 scope was narrowed. Its phase numbers, timing and pilot deliverables are historical. Use the delivery table above for current scope.

#### Earlier phase 0 — Discovery and Design
- Confirm requirements, roles, jurisdictions and document handling (upload vs link)
- List the first set of countries and their obligations
- Agree on hosting (office server or Singapore-based provider), data residency per country, and an AI provider and AI policy (needed before AI work)
- Estimate volumes from existing spreadsheets and folders (companies, users, documents per year)
- Design the data model, permission model and UI wireframes
- **Output**: signed-off requirements, data model, prioritized backlog

#### Earlier phase 1 — Core Foundation (MVP)
The original pilot target covered obligation types and reminder types, document types and categories, people register, beneficial owners, banking, risk, corporate secretarial transactions, assets, relationships and service providers.

- Authentication, roles, scoped access
- Company, shareholder, director, secretary and agent records with history
- Agreements (including shareholder loans and bank facilities)
- Governance (BR, AGM/EGM)
- Compliance obligations (ESN, ESR, AFS/UFS, tax, LOR/COR)
- Document upload with types, versions and expiry (schema ready for text extraction and embeddings later)
- Admin-configurable jurisdiction rules and alert rules, seeded with starter templates for the first countries
- Basic alerts (email and in-app) with configurable lead times
- Audit trail
- Essential reports and Excel/PDF export
- Data import from existing spreadsheets
- **Output**: a usable system for a pilot group of companies

#### Earlier phase 2 — Jurisdictions, Alerts and Reporting
- Full jurisdiction rule management
- Recurring obligations. OB-06 requires confirmation before creating the next occurrence.
- Escalation and acknowledgement. AL-08 excludes snooze.
- Group structure and ownership views
- Dashboards, scheduled reports
- Calendar export
- **Output**: multi-country rollout

#### Earlier phase 3 — AI Model Features
- Document extraction with human review
- Plain-language questions on structured data
- Summaries and inconsistency checks
- Security review and pilot before real documents are used
- **Output**: reduced data entry, easier information retrieval

#### Earlier phase 4 — Advanced AI and Agents
- Meaning-based document search using pgvector (ingestion pipeline: text extraction, chunking, embedding, permission-aware search)
- Narrow agent workflows: onboarding, overdue follow-up, audit pack, weekly monitoring
- Approval steps and full activity logging
- **Output**: automated preparation of routine work, with people approving

#### Earlier phase 5 — Continuous Improvement
- User feedback, rule updates per jurisdiction, performance tuning, new integrations

### Rollout Approach
1. Pilot with a small set of companies and one or two jurisdictions
2. Migrate data from spreadsheets and verify against source
3. Train users by role
4. Extend to remaining companies and countries
5. Review adoption and missed-deadline metrics

---

## 9. Risks and Mitigations

| Risk | Mitigation |
|---|---|
| Poor data quality at migration | Import with validation, user review, reconciliation against source |
| Jurisdiction rules wrong or outdated | Admin-configured rules reviewed by compliance before taking effect, with effective dates and change log |
| Cross-border data restrictions (e.g. China, Indonesia) | Legal review of hosting location and AI data flows before go-live |
| Alerts ignored or not delivered | Escalation, delivery monitoring, dashboard of overdue items |
| Sensitive data exposure | Strict access scopes, encryption, audit, restricted AI data flows |
| AI errors | Human confirmation, source citations, no AI in deadline logic |
| Low user adoption | Involve users early, simple UI, replace spreadsheets completely |
| Scope growth | Phase plan, prioritized backlog, change control |
| Key-person dependency in project | Documented design, shared knowledge |

---

## 10. Success Measures

- Zero missed statutory deadlines after go-live
- Percentage of companies with complete, current records
- Time to prepare an audit or bank information pack
- Reduction in manual data entry time (after AI phase)
- Active users and alert response times

---

## 11. Decisions and Open Items

### 11.1 Confirmed
| Topic | Decision |
|---|---|
| First jurisdictions | Singapore, Hong Kong, Malaysia, Indonesia, China, others to be confirmed |
| Documents | Uploaded into the system |
| Vector search | pgvector in PostgreSQL, built in a later phase |
| Users | Internal only |
| Alert rules | Configurable by admin |
| Jurisdiction rules | Configured by admin, reviewed by compliance |
| Certificate settings | See DT-04. Only Certificate of Incumbency has a seeded maximum age |
| Hosting | Local office server, or a Singapore-based provider (to be decided) |
| ESR | Economic Substance Return (latest confirmation from SY Heng) |
| Person in charge | A name for record only, not linked to a user |
| Company shareholders | Always companies already in the system |
| Categories | Master list managed by admins, multi-select on documents and tasks |
| Access | Within a block, companies and categories are paired. Company access allows profile viewing. The profile edit toggle controls changes |
| Multi-category items | Require the company and at least one matching category in the same block |
| Obligations | Added inside each company with frequency and reminder type; reminder types are an admin list; no master obligation rules by country |
| Task statuses | Pending, In progress, Filed and Closed are prototype examples. Final values and closing behaviour remain open under section 11.2. Overdue, Due soon and Escalated are automatic flags. |
| Assets | Tracked as asset records and as documents |
| Trusts, foundations, partnerships | Out of scope; relationships such as joint venture between companies are in scope |
| Structure chart | Part of the company Overview; one selected company, one step out; companies the user cannot open show as "Other company" |
| First version | Phase 1 covers steps A–C in section 8. The wider pilot scope remains future work |
| Menu | See NV-01–NV-04 and DEC-006 for the three administration areas and account navigation |
| Sensitive data | No sensitive-field or sensitive-document marking at this stage; access is controlled by role only |
| Filing and closing | Done on the task page by changing the status |
| Role access | Blocks of companies and categories plus a Can edit company profile toggle; a category on a company means view and edit; no read-only level |
| Items with several categories | Open to anyone with the company and any one of the categories |
| Reminder types | Timing only; recipient and escalation roles chosen on each task; extra email addresses allowed |
| Ad hoc emails | Same content as role emails for now |
| Recurring tasks | Chosen when creating; next occurrence created on a prompt at close; closing without it marks the series Stopped by user |
| People | Global; any system user can add and edit |

### 11.2 Still Open
1. Final list of countries and which obligations apply to each (to be entered by admins with compliance review).
2. Number of companies, users and documents per year (estimate from current spreadsheets and folders).
3. Office server versus Singapore-based provider (see section 7.4), and data residency limits per country (legal to confirm).
4. AI provider and AI policy (none yet; needed before AI work).
5. Retention periods per document type and country (legal or compliance to confirm).
6. Identity provider, MFA and business email delivery. Administrative SMTP is covered by DEC-005.
7. Who are the first admins and who maintains the reminder types?
8. Legal and data-protection review of storing personal details (ID numbers, addresses, dates of birth) and bank account numbers, which differs between the countries involved.
9. The process behind PEP and sanctions status and the entity risk rating scale: who sets them and what evidence is kept.
10. Which asset fields beyond the basic ones are needed.
11. The final task status values, and which one closes a task, stops reminders and triggers the recurring-task prompt.
12. Whether the Can edit company profile toggle also covers assets and corporate secretarial records (assumed yes).
13. The basis of the 100% holdings check when a company has several share classes.
14. Audit trail for edits to people and other records (planned for a later stage).

---

## 12. Glossary

| Term | Meaning |
|---|---|
| SSIC | Singapore Standard Industrial Classification |
| COI | Certificate of Incumbency |
| BR | Board Resolution |
| AGM / EGM | Annual / Extraordinary General Meeting |
| ESN | Economic Substance Notification |
| ESR | Economic Substance Return |
| AFS / UFS | Audited / Unaudited Financial Statements |
| LOR | Letter of Residency |
| COR | Certification of (Tax) Residency |
| RBAC | Role-Based Access Control |
| Retention | How long a record or document must be kept before it may be deleted |
| pgvector | PostgreSQL extension that stores and searches embeddings for meaning-based search |
| Embedding | Numeric representation of a text passage used to find passages with similar meaning |
| UBO | Ultimate beneficial owner |
| PEP | Politically exposed person |
| UEN | Unique entity number (Singapore registration number) |
| SPV | Special purpose vehicle |
| SSO / MFA | Single Sign-On / Multi-Factor Authentication |
