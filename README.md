# PaycheckRB Web

PaycheckRB uses Next.js App Router, React and Supabase. The administrative dashboard combines closed GPS time entries with manual payroll entries and reports expenses in CAD. English is the default language. The language switch also supports Brazilian Portuguese.

## Local development

Copy `.env.example` to `.env.local` and configure the browser publishable key and server-only variables for a development Supabase project. Keep the Supabase secret key server-side. Install dependencies with `npm ci` and run `npm run dev`.

## Isolated verification

```sh
npm run lint
npm test
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:5548 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=local-test-key npm run build
npx playwright install chromium
npm run test:e2e
```

Playwright starts a locally built Next.js server and a test double for Supabase Auth and PostgREST. RPC calls run the real migration against an isolated PostgreSQL instance using PGlite. Set `CHROMIUM_EXECUTABLE` to use a compatible system Chromium.

## Database migration

`supabase/migrations/20261126003022_payroll_management.sql` extends the existing private `paycheckrb` schema and relies on its existing RPCs. Apply it to a Supabase staging copy of that schema before running the new application against staging. The migration keeps existing employee IDs, locations, time entries and captured rates. It adds optional employee hourly overrides, a manual payroll ledger and service-only RPCs. Blocking an employee or archiving a site affects new work. Historical records remain available.

Manual entries use the selected quantity and captured rate. Closed GPS records retain the historical hourly or daily calculation. When a GPS daily amount spans sites, each site's share is proportional to its recorded hours and the shares sum to the rounded daily amount. The payroll history shows the source of each transaction. Treat a manual entry and an existing clock entry for the same work as separate costs, so record manual payroll only for work that should be added to the ledger.

## Redesigned workspace

Dashboard presets use rolling ranges of 7, 14, 30 and 365 days in the America/Toronto time zone. Use custom dates for a pay cycle with a specific start and end. Workforce and site status cards show current status.

The employee and site reports can open a profile from the management list. Site crew is derived from recorded work and does not represent a scheduling roster. The Completed / Archived filter displays inactive sites through the existing archive and reactivate workflow.

Reports export the displayed rows as UTF-8 CSV for Excel and provide a print layout that browsers can save as a PDF. The application does not require an Excel or PDF library.

## Drywall receivables

Open Drywall on a job site to create reusable board types and enter quantities directly in the size fields, grouped by floor, board type, thickness and width. Use **+ Location** to count a named room or store on the selected floor. Save the worksheet to retain locations, including locations with no counts yet. Board dimensions are in feet, thickness is in inches, and each board type has its own CAD per square foot rate. Each line uses width × length × count and rounds its charge to cents. The total receivable sums those line charges. Catalog price changes apply to new lines and leave saved worksheets intact.

Apply the additive drywall migration to staging before testing the live catalog or worksheets there. Drywall worksheet requests use administrator-only RPCs. These worksheets represent the contractor's payment to the crew owner and are stored independently of employee payroll.
