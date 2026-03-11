import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthProfile, isProjectMember } from "@/lib/auth";

// GET /api/projects/[id] — single project with details
export async function GET(
  _request,
  { params }
) {
  const { id } = await params;
  const profile = await getAuthProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseAdmin = createAdminClient();

  // Check membership for non-admins
  if (profile.role !== "admin") {
    const isMember = await isProjectMember(supabaseAdmin, id, profile);
    if (!isMember) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const { data: project, error } = await supabaseAdmin
    .from("projects")
    .select("*, organizations(*), project_creatives(*, profiles(*))")
    .eq("id", id)
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Also fetch organization clients if project has an org
  let orgClients = [];
  if (project.organization_id) {
    const { data: clients } = await supabaseAdmin
      .from("organization_clients")
      .select("*, profiles(id, email, full_name, role, avatar_url)")
      .eq("organization_id", project.organization_id);
    orgClients = clients ?? [];
  }

  return NextResponse.json({ project, organization_clients: orgClients });
}

// PATCH /api/projects/[id] — update project
export async function PATCH(
  request,
  { params }
) {
  const { id } = await params;
  const profile = await getAuthProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabaseAdmin = createAdminClient();

  // Clients cannot update projects
  if (profile.role === "client") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  if (profile.role === "creative") {
    const isMember = await isProjectMember(supabaseAdmin, id, profile);
    if (!isMember) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const body = await request.json();
  const updates = { updated_at: new Date().toISOString() };

  if (profile.role === "admin") {
    // Admin can update everything
    const { title, organization_id, description, status } = body;
    if (title !== undefined) updates.title = title;
    if (organization_id !== undefined) updates.organization_id = organization_id;
    if (description !== undefined) updates.description = description;
    if (status !== undefined) updates.status = status;
  } else {
    // Creative can only update status
    const { status } = body;
    if (status !== undefined) updates.status = status;
  }

  const { data, error } = await supabaseAdmin
    .from("projects")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ project: data });
}
