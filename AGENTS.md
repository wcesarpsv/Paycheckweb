# PaycheckRB

Maintain Paycheckweb, the existing Next.js application. Keep the legacy application out of development. Work on a dedicated development branch.

- Preserve employee IDs, relationships, payroll history and historical rates. Employee blocking and site archiving retain the corresponding records. Never expose employee or payroll deletion through management screens.
- Enforce active employee and site selection on the server and in the database. Verify administrator permissions for payroll and management operations. Keep service credentials server-side.
- Use CAD. Default to English and support Brazilian Portuguese throughout the interface.
- Calculate manual hourly and daily payroll from quantity and the applied rate. Preserve the existing GPS clock workflow and its historical payroll rules.
- Review database changes against the existing schema. Verify migrations in an isolated database and run automated tests, lint, the production build, and desktop and mobile acceptance checks.
- Production deployments, destructive database operations and record deletion require explicit approval.
