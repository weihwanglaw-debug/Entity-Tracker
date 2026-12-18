# AGENTS.md: Company Tracking System

Project instructions for Codex, Claude and other contributors. Read this file before every task. Review the [decision register](docs/company-tracking-system-requirements.md#decision-register) before comparing code with older plans or mockups.

## What this project is
An internal web system that keeps the records and documents of every company in a group in one place, reminds people before deadlines, and limits each person to the companies and categories they were given. Users are internal staff (company secretarial, finance, legal, management). The data is sensitive: shareholders, directors, beneficial owners, personal details, bank details and loan agreements.

## Sources of truth, in this order
1. `docs/company-tracking-system-requirements.md`: the requirements, with IDs such as AR-04 or OB-06. If code and this file disagree, the requirements win.
2. `design/reference/*.html` and `design/styles.css`: the screens to copy (index: `design/index.html`, 34 original screens plus shared message examples).
3. This file.

The approved decisions and [delivery scope](docs/company-tracking-system-requirements.md#delivery-scope) take precedence over earlier roadmap text and archived designs. Treat approved choices with security trade-offs as risks to report. Pending proposals do not authorise implementation. If a conflict remains or the task depends on an open decision, stop and ask. Do not guess. Put the requirement IDs in commit messages.

## Approved project decisions

This root file and docs/company-tracking-system-requirements.md are canonical. The files/ export, root requirements duplicate and mockup exports are archived. Keep them out of Git.
Use the root design directory and its stylesheet. Use native inputs and selects, with selects and removable chips for multiple choices. Do not build custom date pickers or multi-selects. No inline styles or colours outside tokens.
Administrators set initial user passwords. Users change their own passwords. Passwords are 6–128 characters without composition rules. Keep the system name in the single system_settings record. Use the public branding response for the title, authentication screens, sidebar and footer.
Only System administrators see Master lists, Master setup and Users and roles. Existing /admin routes keep their URLs. The signed-in name opens My account, which shows the user's own access and the change password action. Keep sign-out in the header. Use a compact icon rail on tablets and a drawer on phones.
Inactive categories retain grants and cannot be newly selected. A role block reference prevents category deletion. Treat Certificate of Incorporation like any ordinary Active document type. Do not add a tracking column. Document types are alphabetical with a Categories column and category filter. Do not restore group headings.

## Stack
- Front end: React, TypeScript and Vite (confirmed).
- Back end and database: a real API in front of a real database from the start. Approved stack: ASP.NET Core 10, Npgsql and PostgreSQL 18.
- Sign-in: email and password behind a single interface, so single sign-on can replace it later. Hash passwords. Never commit secrets or a default password. A setup script creates the first System administrator and asks for the password.
- Email is limited to administrator-triggered password resets and test messages to the signed-in administrator. Hosting and other email workflows remain undecided. Never expose protected settings through public branding, API responses, logs or Git.
- In Master setup, reuse the grouped settings grid with one inline editor at a time. Reset uses the shared default configured by a System administrator, advises a password change by email, and invalidates sessions on success. Preserve the current password if SMTP submission fails. Technical SMTP settings belong only in the ignored .local/appsettings.json file.
- No development modes: no switch-user control, development banner or database reset button. The administrator password reset is a business action. Test by signing in as seeded users and with automated tests against a test database.
- Structure chart: React Flow (`@xyflow/react`) with a layout package (Dagre or ELK). Check each package's licence before adding it.
- Commands are documented in README.md. Run scripts/verify.ps1 for the complete suite.

## API rules
- A proper REST API under `/api/v1`, JSON, with an OpenAPI document kept in the repo. Generate the front end's typed client from it so the two cannot drift.
- Build only the endpoints the current phase needs, and add more as later phases need them. List the endpoints in your plan before adding them.
- Enforce authentication and permissions on the server for protected endpoints. Sign-in, the CSRF token and public branding are available before authentication. The front end only hides menus and buttons for convenience.
- Use consistent error responses with field-level validation errors, paging, sorting and filtering on lists, and optimistic concurrency on editable records so a stale edit is rejected.
- Every database change is a migration file in Git. Never change the database by hand. State the proposed tables in your plan, and update `docs/data-model.md` with each migration.
- Seed fictional data only, with a script that can be re-run on an empty database.

## Phase 1 scope
Foundation (shell, routing, shared components, API, database, sign-in, tests), user access management (users, roles, access blocks, role members, role history, built-in System administrator), and the five master lists (categories, obligation types, reminder types, document types, service providers). Users and roles, Master lists, Master setup and My account are functional. Other business modules remain unavailable. The access block editor needs companies to pick from, so include a minimal read-only companies lookup with fictional seeded companies. The full company module comes later.

## Design rules
- Use the [design guide](design/README.md) for approved differences from the original screens. Responsive navigation, Lucide icons, logo upload, the shared settings grid and message dialogs are part of the baseline.
- Inspect equivalent screens and name shared components in the proposal. Reuse existing controls. Check the UI guard and review behaviour and appearance separately at desktop and relevant narrow widths.
- Use `design/styles.css` only. Copy class names and markup from `design/reference/`. Do not write inline styles, new colours, new fonts or new component styles. If something is missing, ask first. Add a class only for a real new pattern, and keep colours as the tokens in `:root`.
- Tokens: `--bg #171E28`, `--bg2 #1B2530`, `--card #202B39`, `--raised #2D3C50`, `--line #405064`, `--tx #FFFFFF`, `--tx2 #AABBD0`, `--accent #E1EAF4`, `--cta #FF987D` (text on it is `--bg`), states `--ok`, `--warn`, `--err`.
- The short class names (`.f`, `.fg`, `.a`, `.p`, `.on`, `.li`, `.sec`) come from the prototype. Wrap them in components; do not rename them.
- Use real `<button>`, `<a>`, `<label>`. Never put click handlers on a `div` or `span`. Keep the focus outlines in section 15 of the stylesheet.
- Keep form dialogs in the main area. Use ModalProvider and useModal for full-window messages, confirmations and choices following reference 38. Keep field errors beside the input. Use useUnsaved only for changed records. Offer Keep editing and Discard when leaving. Clean and reverted forms, explicit Cancel and successful saves need no warning. Browser exits use the browser's own prompt.
- Task status steps are one component (`.steps`, `.step--done/now/todo`).
- Names, dates and numbers in the reference screens are samples. Keep fake seed data in one folder. Never copy samples in as real data.
- Each screen should match its reference at 1360 px wide. Compare in a browser if you have the tool.

## Rules that must not be broken

### Access
- A role has one or more access blocks. A block is: companies (or All companies) + categories (or All categories) + a **Can edit company profile** toggle. "All" includes companies and categories added later.
- Company and category are paired inside a block. A category granted for company A never applies to company B. Access from all blocks and roles is combined as a set of company and category pairs.
- Having a company and category means the user can view and edit tasks and documents in that scope. There is no read-only level, no separate View/Edit levels and no approver permission.
- An item with several categories is open to a user who has the item's company and **any one** of its categories.
- Anyone with a block for a company can view its profile. The toggle controls editing all company information: details, risk, banking, service providers, shareholders, directors, beneficial owners and relationships (assets and corporate secretarial records are assumed covered: open item).
- Users and roles access comes only from the built-in System administrator role and is separate from company and category access.
- Removed access takes effect at once: the user loses tasks, documents and alerts, stops getting role emails, and opening an email link checks current access.
- Put the check in one service on the server (`api/access`). Every list, detail, search, count, report, alert and email must use it. The front end is never the only check. Enforce System administrator membership on Users and roles, Master setup and Master lists. Menu visibility follows server permissions.

### Tasks and reminders
- No owner or assignee. Record who created the task and keep a history of updates (status, reminders, links between occurrences).
- Add task form order: task type or title, company, one-time or recurring (frequency if recurring), due date, categories, reminder type. Then a reminder summary and a separate Customise reminders section. Categories offered are only those the creator can manage for the company.
- Reminder types hold timing only (steps, overdue repeat, escalation timing). Recipients are chosen on each task: roles (only roles with members who have the company and any task category), optional escalation roles, and extra email addresses (validated, no duplicates). No individual-user picker. Role members and extra addresses get the same email.
- Check each role member's access when the email is sent. Existing tasks keep their configured roles, emails and documents when companies, categories or access change.
- Recurring: when a recurring task is closed, ask "Create the next occurrence?" with an editable due date and the choices Create next task or Close without creating. Carry forward the task details, categories and reminder settings for review. Allow only one next occurrence, and link occurrences in the history. Closing without creating marks the series **Stopped by user**, with a way to create the next task later. Never create the next task automatically.
- **Status values are not final.** Keep them in one configurable list. The four in the prototype (Pending, In progress, Filed, Closed) are samples. Do not tie behavior to their names. Which status closes a task, stops reminders and triggers the prompt is an open item.
- Linking documents to a task: same company, shares at least one category with the task, and the user can access the document. Task access does not grant document access. Show "A linked document you cannot access" where needed.

### Documents
- At least one category. The uploader can choose only categories they can manage for that company. Document types suggest default categories. A type can have a needs-expiry-date setting or a maximum age, not both.

### People and ownership
- People are global: any system user can add and edit any person. Roles in companies the user cannot access show as "Other company". Record last updated by and on. A person who holds any role cannot be deleted.
- The shareholder register records direct holdings only. Beneficial owners are a separate register and are not assumed identical. The structure chart uses company shareholding links only, shows one step out from the selected company, and shows companies the user cannot open as "Other company" with "Other shareholders". The 100% holdings warning is on hold.

## Out of scope: do not build
Approval workflows or approver permissions, AI features, filing with government portals, accounting, a read-only access level, trusts, foundations and partnerships, automatic creation of the next task, alert snooze, task owners, and an individual-user recipient picker.

## Open items: do not decide, ask or make it a clearly marked setting
- Final task status values and what each one does.
- Whether the profile toggle covers assets and corporate secretarial records.
- The basis of the 100% holdings check with several share classes.
- Audit trail (planned later); legal review of storing personal and bank details; the process behind PEP, sanctions and risk rating; asset fields.
- Single sign-on, MFA, business reminder delivery, hosting, retention and separation of sample data from production setup (DEC-011).

## How to work
- Separate discussion and implementation. Read-only checks can precede approval. Before any persistent change, explain the request, evidence, solution, exact files and systems, risks, rollback and checks. Stop for explicit approval in a separate response. Renew approval if scope changes.
- For approved product changes, update the decision register, affected requirements and supporting guides together. Distinguish current behaviour from pending work. Never publish passwords, private configuration or personal details.
- Plan first. For each task: read the matching requirement rows and reference screens, propose a plan, wait for approval, then build in small steps. Make the smallest change that works and avoid unrelated refactors.
- Ask before adding a dependency, changing the data model, deleting files, or running anything that deletes data.
- Never put real personal data (passport numbers, addresses, bank numbers) in code, fixtures, tests, logs, prompts or commits.
- Tests are required for the access engine, run against a test database: a Finance grant on company B does not give Finance on company A; "All categories" includes a category created later; a Finance and Legal item is visible to a Finance-only user; removing a role hides items at once; email sending skips members who lost access. Also test the recurring prompt (no duplicates), recipient validation and the picker filters.
- Before saying a task is done: lint, typecheck and tests pass, the screen matches its reference, and you have listed what you did not do and what you assumed.
- Use git: one commit per logical step, with the requirement IDs in the message.
- Reply in English in plain language, and explain the plan before editing.

## Build order
1. Foundation: shell, routing, `styles.css`, shared components, API, database, sign-in, first administrator, tests.
2. Users, roles, access blocks and the access engine (with tests); minimal companies lookup.
3. The five master lists.
Stop for review after each step, with a commit and a short summary. The [checkpoint history](README.md#phase-1-checkpoints) records completed steps. Companies, people and ownership are proposed for Phase 2 and await separate approval.

## Terms
COI: Certificate of Incumbency. ESN: Economic Substance Notification. ESR: Economic Substance Return. AFS/UFS: audited/unaudited financial statements. LOR: Letter of Residency. COR: Certification of (Tax) Residency. SSIC: Singapore Standard Industrial Classification. UBO: ultimate beneficial owner. PEP: politically exposed person.
