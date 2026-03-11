# Database Migrations

Run these migrations in order in the Supabase SQL Editor when setting up a new environment.

| Migration | Description |
|-----------|-------------|
| `001_create_profiles.sql` | Profiles table, RLS policies (admin-only create/update/delete), and auto-create trigger |

## After running migrations

1. Create an admin user via **Authentication > Users > Add user**
2. In **Table Editor > profiles**, set that user's `role` to `admin`
3. The admin can then create other users from the app
