# Creative Studio Portal

A client portal platform for creative studios. Three roles — **Admin**, **Creative**, and **Client** — each with a distinct experience. The platform tracks projects through a production lifecycle, handles file delivery, and uses Google Gemini to bridge the gap between internal production notes and client-facing communication.

Built with **Next.js** (App Router), **Supabase** (Auth, Database, Storage, RLS, Realtime), and the **Gemini API**.

## Local Setup

### Prerequisites

- Node.js 18+
- npm
- A Supabase project (you should have received an invitation)

### 1. Clone and install

```bash
git clone <repo-url>
cd creative-studio-portal
npm install
```

### 2. Environment variables

Copy the example file and fill in your Supabase and Gemini credentials:

```bash
cp .env.example .env.local
```

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Dashboard → Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Same page — `anon` / `public` key |
| `SUPABASE_SECRET_KEY` | Same page — `service_role` / `secret` key |
| `SUPABASE_ACCESS_TOKEN` | supabase.com → Account → Access Tokens |
| `GEMINI_API_KEY` | Google AI Studio → API Keys |

### 3. Initialize the database

Push the schema and RLS policies to your Supabase project:

```bash
SUPABASE_ACCESS_TOKEN=$(grep SUPABASE_ACCESS_TOKEN .env.local | cut -d= -f2) npx supabase db push
```

This runs all migration files in `supabase/migrations/` (001–011) which create:
- Tables: `profiles`, `organizations`, `organization_clients`, `projects`, `project_creatives`, `client_updates`, `project_files`
- Enums: `user_role` (admin, creative, client), `project_status` (brief, in_production, review, delivered)
- SECURITY DEFINER helpers: `is_admin()`, `is_creative()`, `is_project_member()`, `get_own_role()`
- RLS policies on every table and the storage bucket
- A `handle_new_user` trigger that auto-creates a profile row on signup
- A `protect_role_column` trigger that prevents role self-escalation
- Realtime enabled on `client_updates`

The merged schema is also available in `schema.sql` for reference.

### 4. Create the storage bucket

In the Supabase Dashboard, go to **Storage** and create a bucket named `project-files` with **public access OFF**. (The migration attempts this via SQL, but you may need to create it manually if it doesn't exist.)

### 5. Seed the first admin

Create your first user via the Supabase Dashboard (Authentication → Users → Add User). Then update their role:

```sql
UPDATE public.profiles SET role = 'admin' WHERE email = 'your-email@example.com';
```

All subsequent users can be created from the Admin panel in the app.

### 6. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). You'll be redirected to the login page.

## Project Structure

```
src/
├── app/
│   ├── (auth)/              — login, auth callback
│   ├── (app)/               — authenticated layout (sidebar + topbar)
│   │   ├── dashboard/       — role-based project summaries
│   │   ├── projects/        — project list, create, detail (tabbed: updates, files, members)
│   │   ├── admin/           — user management, organization management
│   │   └── profile/         — update name, pick avatar
│   └── api/                 — all server-side API routes
├── components/              — app shell, sidebar, topbar, theme toggle
├── lib/                     — supabase clients, auth helpers, gemini integration
└── types/                   — database types
supabase/
└── migrations/              — 11 SQL migration files (schema + RLS)
```

## Key Design Decisions

- **RBAC is enforced at two layers**: API routes check roles server-side; Supabase RLS policies enforce the same rules at the database level. A client querying the database directly cannot see internal notes or other clients' data.
- **Raw notes are ephemeral**: the AI Brief Generator accepts a raw note, calls Gemini, and returns a draft. The raw note is never persisted — only the published client update is stored.
- **Signed URLs for files**: all file downloads go through server-side signed URLs with a 1-hour expiry. No direct public links.
- **Realtime updates**: the client timeline uses Supabase Realtime subscriptions on the `client_updates` table, so published updates appear without a page refresh.

## SQL Migrations

All schema and RLS policies are in `supabase/migrations/`:

| File | Purpose |
|---|---|
| `001_create_profiles.sql` | Auth profiles table |
| `002_fix_rls_recursion.sql` | `is_admin()` SECURITY DEFINER helper |
| `003_add_projects.sql` | Projects and client updates tables |
| `004_client_updates.sql` | Refine client updates |
| `005_structured_client_updates.sql` | Add headline, body, tone_flag, status_note |
| `006_organizations_and_status.sql` | Organizations table, project_status enum |
| `007_org_clients_and_project_creatives.sql` | Join tables, `is_project_member()` |
| `008_protect_role_column.sql` | Trigger to prevent role self-escalation |
| `009_enable_realtime_client_updates.sql` | Realtime publication |
| `010_rls_tighten.sql` | `is_creative()` helper, write policies for creatives |
| `011_rls_lock_role_column.sql` | `get_own_role()`, RLS WITH CHECK on profile updates |
