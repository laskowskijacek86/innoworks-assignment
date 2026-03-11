import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth";

// GET /api/admin/users/search?q=term&role=creative
export async function GET(request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") || "";
  const role = searchParams.get("role");

  if (!q.trim()) {
    return NextResponse.json({ users: [] });
  }

  const supabaseAdmin = createAdminClient();
  const pattern = `%${q}%`;

  let query = supabaseAdmin
    .from("profiles")
    .select("*")
    .or(`full_name.ilike.${pattern},email.ilike.${pattern}`)
    .limit(20);

  if (role) {
    query = query.eq("role", role);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // For client searches, attach org membership info
  if (role === "client" && data && data.length > 0) {
    const userIds = data.map((u) => u.id);
    const { data: memberships } = await supabaseAdmin
      .from("organization_clients")
      .select("user_id, organizations(name)")
      .in("user_id", userIds);

    if (memberships) {
      const orgMap = new Map();
      for (const m of memberships) {
        const org = m.organizations;
        if (org) orgMap.set(m.user_id, org.name);
      }
      const enriched = data.map((u) => ({
        ...u,
        organization_name: orgMap.get(u.id) ?? null,
      }));
      return NextResponse.json({ users: enriched });
    }
  }

  return NextResponse.json({ users: data });
}
