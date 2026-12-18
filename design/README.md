# Design guide

Use the [decision register](../docs/company-tracking-system-requirements.md#decision-register) and NV-01–NV-04 when a prototype differs from the working application. The [reference index](index.html) contains 34 original HTML screens and the [shared message examples](reference/38-MessageDialogs.html). Sample names, menu labels and counts illustrate the prototype.

## Approved changes since the original screens

| Area | Current pattern |
|---|---|
| Navigation | Use [AppShell](../web/src/components/Shell.tsx). Administrators see Master lists, Master setup and Users and roles. The original Admin label is superseded. The signed-in name opens My account. Sign out is in the header. The footer uses the company name or falls back to the system name. |
| Responsive layout | Default to the full sidebar from 1200px, compact icons from 768px to 1199px and an opening drawer below 768px. Users can toggle the desktop and tablet sidebar. Keep accessible names and keyboard focus when labels are hidden. |
| Branding and authentication | Reuse BrandLogo with the configured system name. Centre sign-in, password and no-access screens. Self-service password change is available in My account. The earlier forced-change mockup does not define current reset policy. |
| Master setup | Keep Branding, Security and Email configuration as separate sections. Edit one row at a time using the pencil, Save and Cancel. Mask the shared password. Display sender settings, application URL and Send test email. Technical SMTP credentials stay outside the UI. |
| Document types | Reference 20 predates DEC-010. Show one alphabetical grid with Categories, Add category and All categories. Keep removable chips, search and status filtering. Omit the Group field and group headings. |
| Messages | Use [ModalProvider and useModal](../web/src/components/Modal.tsx) for shared notifications, conflicts and confirmations. Keep field validation beside the control. Use Keep editing and Discard when leaving changed records. A clean or reverted form, explicit Cancel and successful save need no warning. |

## Shared components and styles

- Import [styles.css](styles.css) once from [the React entry point](../web/src/main.tsx). It includes the approved responsive, authentication, dialog and grid extensions. Use `:root` tokens including `--scrim`. Avoid inline styles, new colour literals and parallel stylesheets.
- Reuse [Button, Card, FormField, FieldMessage and PageHeader](../web/src/components/ui.tsx) and [DataTable, Selection, StatusPill, Pager and Dialog](../web/src/components/admin.tsx). Use the existing native inputs and selects inside the approved patterns. Selection pairs a select with removable chips.
- Use `lucide-react` 1.94.0 (ISC) for icons. Keep text alternatives on icon-only actions. Preserve section 15 focus outlines and disabled states. Inter loads by CSS import. Only the dark theme is implemented.
- The structure chart in the prototype is SVG. For a future approved React Flow implementation, refer to `org-node` and `org-edge` in section 13.

## Verification

Run `npm --prefix web run lint` for the UI guard and `./scripts/verify.ps1` for the full suite. Check equivalent controls and interactions separately from functional results. Compare the intended changes at 1360px and inspect phone and tablet layouts where relevant. The [browser tests](../web/tests) compare selected computed styles and capture screenshots for visual inspection. They do not assert pixel identity. The suite blocks the external font request in comparisons so both views use the same fallback.
