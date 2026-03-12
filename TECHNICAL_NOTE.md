# Technical Note

## What I built — and what I left out

**Built:** All three core user journeys are complete and functional. Admins can create projects, assign creatives, create client accounts, and manage organizations. Creatives can write raw internal notes, generate polished client updates via the Gemini AI Brief Generator, publish updates to the client timeline, upload files, and mark them as client-ready. Clients see a read-only view of their project with published updates (via Realtime — no refresh needed) and downloadable files. RBAC is enforced at both the API layer (explicit 403 responses) and the database layer (RLS on every table). Role self-escalation is blocked by a database trigger and RLS WITH CHECK constraints. File delivery uses server-side signed URLs with 1-hour expiry.

**Deliberately left out:**
- **Project deletion** — the spec mentions it but I prioritized getting the three journeys airtight over adding destructive operations. Adding it is trivial (soft-delete flag + RLS policy).
- **Notification system** — no email or in-app notifications when updates are published. Realtime covers the "client is already looking at the page" case; push notifications would be the next investment.
- **Audit logging** — no log of who changed what. Would add a `project_activity` table with trigger-based inserts for a production deployment.
- **Creatives updating project status via RLS** — creatives can update status through the API route (which uses the admin client), but the RLS SELECT-only policy for project members means they can't do it via the browser client directly. This is intentional: the API route validates membership and acts as the trust boundary.

## Schema design

The schema centers on three relationships: **organizations own projects**, **creatives are assigned to projects**, and **clients belong to organizations**.

- `organizations` → `projects` (one-to-many via `organization_id`)
- `organization_clients` (many-to-many join: organizations ↔ client users)
- `project_creatives` (many-to-many join: projects ↔ creative users)

A client sees a project because their organization owns it — not because they're directly linked to the project. This means when a new project is created for an existing organization, every client in that org can see it automatically. The `is_project_member()` SECURITY DEFINER function encapsulates this logic for RLS policies: it checks both the `project_creatives` table (for creatives) and the `organization_clients` → `projects` join (for clients).

The `project_status` enum (`brief → in_production → review → delivered`) is enforced at the column level. `client_updates` stores only published content (headline, body, status_note, tone_flag) — raw notes are never persisted.

## How RBAC is enforced

**Two independent layers, both mandatory:**

1. **API routes (application layer):** Every route calls `requireAdmin()` or checks `isProjectMember()` before any database operation. Unauthorized requests receive an explicit `{ error: "Unauthorized" }` JSON response with HTTP 403 — never an empty array or redirect.

2. **Supabase RLS (database layer):** Every table has RLS enabled. Policies use SECURITY DEFINER helper functions (`is_admin()`, `is_creative()`, `is_project_member()`) to avoid infinite recursion. Write policies on `client_updates` and `project_files` require `is_creative()`, so a client with a browser Supabase client cannot insert or update rows. The `profiles` table has a `WITH CHECK` constraint using `get_own_role()` to prevent role changes, backed by a `BEFORE UPDATE` trigger as defense-in-depth.

If the application layer were completely bypassed, a client querying Supabase directly still cannot see internal notes (only `published = true` rows), other organizations' data, or files not marked `ready_for_client`.

## What I'd change for production

**Data & performance:**
- **Pagination** — every list endpoint (projects, users, client updates, files, organizations) fetches all rows with no `.range()` or `.limit()`. Would add `page`/`per_page` query params with Supabase `.range()` and return a `total` count for frontend pagination controls. The dashboard DB queries should also `.limit(6)` instead of fetching all and slicing in JS. The organizations page has an N+1 problem (fetches detail for every org in a loop) that should be replaced with a single query using aggregate counts.
- **Add `updated_at` triggers** — currently set on insert only; should auto-update via `BEFORE UPDATE` triggers.
- **Indexes** — add indexes on `client_updates(project_id, created_at)` and `project_files(project_id, created_at)` for paginated queries. The join tables already have indexes.

**Security & reliability:**
- **Rate-limit the Gemini endpoint** — the AI route has no throttling; a malicious creative could run up API costs. Would add per-user rate limiting (e.g. 10 requests/minute).
- **Input validation** — API routes trust request body shapes; would add schema validation (e.g. Zod) at each endpoint to reject malformed payloads early.
- **CSRF protection** — Next.js API routes don't have built-in CSRF tokens; would add `SameSite` cookie enforcement and origin checking for mutation endpoints.
- **File upload limits** — no max file size or type validation; would add server-side checks (e.g. 50MB cap, allowlisted MIME types) and per-project storage quotas.

**Operations:**
- **Audit logging** — no log of who changed what. Would add a `project_activity` table with trigger-based inserts for compliance and debugging.
- **Email invitations** — currently admins create users with a password; production should use magic links or Supabase invite emails.
- **CI/CD with migration validation** — run RLS policy tests (like the ones in `tests/`) in CI before deploying schema changes.
- **Error monitoring** — no Sentry or equivalent; API errors are returned to the client but not logged server-side.
- **Backups & disaster recovery** — relying on Supabase's built-in point-in-time recovery; would configure daily logical backups for the production project.
