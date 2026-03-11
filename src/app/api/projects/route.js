import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthProfile, requireAdmin } from "@/lib/auth";

// GET /api/projects — list projects (role-filtered)
export async function GET() {
  const profile = await getAuthProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseAdmin = createAdminClient();

  if (profile.role === "admin") {
    const { data, error } = await supabaseAdmin
      .from("projects")
      .select("*, organizations(*), project_creatives(*, profiles(*))")
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ projects: data });
  }

  if (profile.role === "creative") {
    // Creatives see projects they're assigned to
    const { data: assignments, error: assErr } = await supabaseAdmin
      .from("project_creatives")
      .select("project_id")
      .eq("user_id", profile.id);

    if (assErr) return NextResponse.json({ error: assErr.message }, { status: 500 });

    const projectIds = (assignments ?? []).map((m) => m.project_id);
    if (projectIds.length === 0) {
      return NextResponse.json({ projects: [] });
    }

    const { data, error } = await supabaseAdmin
      .from("projects")
      .select("*, organizations(*), project_creatives(*, profiles(*))")
      .in("id", projectIds)
      .order("created_at", { ascending: false });

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ projects: data });
  }

  // Client: see projects through their organization
  const { data: orgMemberships, error: orgErr } = await supabaseAdmin
    .from("organization_clients")
    .select("organization_id")
    .eq("user_id", profile.id);

  if (orgErr) return NextResponse.json({ error: orgErr.message }, { status: 500 });

  const orgIds = (orgMemberships ?? []).map((m) => m.organization_id);
  if (orgIds.length === 0) {
    return NextResponse.json({ projects: [] });
  }

  const { data, error } = await supabaseAdmin
    .from("projects")
    .select("*, organizations(*), project_creatives(*, profiles(*))")
    .in("organization_id", orgIds)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ projects: data });
}

// POST /api/projects — create project (admin only)
export async function POST(request) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await request.json();
  const { title, organization_id, description, status, member_ids } = body;

  if (!title) {
    return NextResponse.json({ error: "Title is required" }, { status: 400 });
  }

  const supabaseAdmin = createAdminClient();

  // Create the project
  const { data: project, error } = await supabaseAdmin
    .from("projects")
    .insert({
      title,
      organization_id: organization_id || null,
      description: description || null,
      status: status || "brief",
      created_by: admin.id,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Add creatives if provided
  if (member_ids && member_ids.length > 0) {
    // Verify all users are creatives
    const { data: users } = await supabaseAdmin
      .from("profiles")
      .select("id, role")
      .in("id", member_ids);

    const nonCreatives = (users ?? []).filter((u) => u.role !== "creative");
    if (nonCreatives.length > 0) {
      return NextResponse.json(
        { error: "Only creative users can be added to projects" },
        { status: 400 }
      );
    }

    const members = member_ids.map((userId) => ({
      project_id: project.id,
      user_id: userId,
    }));

    const { error: memErr } = await supabaseAdmin
      .from("project_creatives")
      .insert(members);

    if (memErr) {
      return NextResponse.json({ error: memErr.message }, { status: 500 });
    }
  }

  return NextResponse.json({ project }, { status: 201 });
}
