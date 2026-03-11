# Creative Studio Portal

## Tech Stack
- **Framework**: Next.js 16 (App Router, TypeScript, Turbopack)
- **Styling**: Tailwind CSS 4
- **Backend**: Supabase (Auth, Database, RLS)
- **Package Manager**: npm

## User Roles
- **Admin** — manages users, full access. Role cannot be changed via UI.
- **Creative** — creative team member
- **Client** — external client

No public signup. Admins create all users via the admin panel.

## Supabase

### Running Migrations
After creating a migration file, always run it yourself — do not leave it for the user.
```bash
SUPABASE_ACCESS_TOKEN=$(grep SUPABASE_ACCESS_TOKEN .env.local | cut -d= -f2) npx supabase db push
```

Migration files are in `supabase/migrations/` and must follow the naming pattern `<number>_name.sql` (e.g. `004_client_updates.sql`). Next migration number: **011**.

### RLS Notes
- Admin policies use `public.is_admin()` — a SECURITY DEFINER function that bypasses RLS to check role. DO NOT use `EXISTS (SELECT FROM profiles ...)` directly in policies — it causes infinite recursion.
- `public.is_creative()` — SECURITY DEFINER helper that returns true if the current user has role `'creative'`. Used in write policies to prevent clients from writing via browser client.
- `public.is_project_member(project_id)` — SECURITY DEFINER helper that returns true if user is in `project_creatives` for that project OR is in `organization_clients` for the project's org.
- The trigger `handle_new_user` also uses SECURITY DEFINER with `SET search_path = public` (required because it runs as `supabase_auth_admin`).

### Supabase Clients
- `src/lib/supabase/client.ts` — browser client (uses publishable key)
- `src/lib/supabase/server.ts` — server component client (uses publishable key)
- `src/lib/supabase/admin.ts` — admin client (uses secret key, bypasses RLS)
- `src/lib/supabase/middleware.ts` — session refresh + route protection

### Environment Variables
```
NEXT_PUBLIC_SUPABASE_URL              — Supabase project URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY  — Public/publishable API key (NOT legacy anon JWT)
SUPABASE_SECRET_KEY                   — Secret API key (server-side only)
SUPABASE_ACCESS_TOKEN                 — Personal access token for Supabase CLI
GEMINI_API_KEY                        — Google Gemini API key (for AI note polishing)
```

## Project Structure
```
src/
├── app/
│   ├── (auth)/              — login, auth callback (no public signup)
│   ├── (app)/               — authenticated layout with sidebar + topbar
│   │   ├── layout.tsx       — fetches profile, wraps with AppShell + ThemeProvider
│   │   ├── dashboard/       — protected dashboard (role-based project summaries)
│   │   ├── projects/        — project list, create, detail (role-based views)
│   │   │   ├── page.tsx     — projects list (admin: all, creative/client: assigned)
│   │   │   ├── new/         — create project form (admin only)
│   │   │   └── [id]/        — project detail (tabbed: updates, files, members)
│   │   ├── admin/
│   │   │   ├── users/       — admin user management (create, list, change roles)
│   │   │   └── organizations/ — admin org management (create, rename, delete, manage clients)
│   │   └── profile/         — user profile (update name, pick avatar)
│   ├── api/
│   │   ├── admin/users/     — admin API (GET list, POST create, PATCH update role)
│   │   │   └── search/      — user search API (GET search by name/email + role)
│   │   ├── organizations/   — organizations API (GET list, POST create)
│   │   │   └── [id]/        — org detail (GET, PATCH rename, DELETE)
│   │   │       └── clients/ — org client management (POST add, DELETE remove) — admin only
│   │   ├── projects/        — projects CRUD (GET list, POST create)
│   │   │   └── [id]/        — single project (GET detail, PATCH update)
│   │   │       ├── members/ — creative assignment (POST add, DELETE remove)
│   │   │       ├── generate-update/ — AI polish raw note → returns draft JSON (POST, ephemeral)
│   │   │       ├── client-updates/ — client updates (GET list, POST create, PATCH update, DELETE)
│   │   │       └── files/   — files (GET list, POST upload, PATCH toggle ready)
│   │   └── profile/         — profile API (PUT update name/avatar)
│   └── page.tsx             — redirects to /dashboard
├── components/
│   ├── app-shell.tsx        — sidebar + topbar + content wrapper
│   ├── sidebar.tsx          — collapsible sidebar, mobile drawer, role-based nav
│   ├── topbar.tsx           — hamburger, theme toggle, user avatar dropdown
│   ├── theme-provider.tsx   — dark/light mode context, persists to localStorage
│   └── theme-toggle.tsx     — sun/moon toggle
├── lib/
│   ├── supabase/            — client, server, admin, middleware
│   ├── auth.ts              — shared auth helpers (getAuthProfile, requireAdmin, isProjectMember)
│   ├── gemini.ts            — Gemini API integration for note polishing
│   └── avatars.ts           — 20 base64 SVG avatars
└── types/
    └── database.ts          — Organization, OrganizationClient, Profile, Project, ProjectCreative, ClientUpdate, ProjectFile types
supabase/
└── migrations/              — SQL migration files (001–008)
```

## UI/Theme
- Dark/light mode via CSS variables in globals.css + `.dark` class on `<html>`
- Theme colors: background, foreground, card, border, muted, sidebar variants
- Middleware handles auth redirects — do NOT add redirect("/login") in (app) layout (causes loops). Use fallback profile instead.
