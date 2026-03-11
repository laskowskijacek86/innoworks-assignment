import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthProfile, requireAdmin } from "@/lib/auth";

// GET /api/organizations — list orgs (admin: all, others: own orgs)
export async function GET() {
  const profile = await getAuthProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseAdmin = createAdminClient();

  if (profile.role === "admin") {
    const { data, error } = await supabaseAdmin
      .from("organizations")
      .select("*")
      .order("name");

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ organizations: data });
  }

  // Non-admins: return orgs they belong to via organization_clients
  const { data: memberships, error: memErr } = await supabaseAdmin
    .from("organization_clients")
    .select("organization_id")
    .eq("user_id", profile.id);

  if (memErr) return NextResponse.json({ error: memErr.message }, { status: 500 });

  const orgIds = (memberships ?? []).map((m) => m.organization_id);
  if (orgIds.length === 0) {
    return NextResponse.json({ organizations: [] });
  }

  const { data, error } = await supabaseAdmin
    .from("organizations")
    .select("*")
    .in("id", orgIds)
    .order("name");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ organizations: data ?? [] });
}

// POST /api/organizations — create org (admin only)
export async function POST(request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await request.json();
  const { name } = body;

  if (!name?.trim()) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const supabaseAdmin = createAdminClient();

  const { data, error } = await supabaseAdmin
    .from("organizations")
    .insert({ name: name.trim() })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ organization: data }, { status: 201 });
}
