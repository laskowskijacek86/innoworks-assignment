import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth";

// GET /api/organizations/[id] — org detail with clients and projects
export async function GET(
  _request,
  { params }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  const supabaseAdmin = createAdminClient();

  const [orgResult, clientsResult, projectsResult] = await Promise.all([
    supabaseAdmin.from("organizations").select("*").eq("id", id).single(),
    supabaseAdmin
      .from("organization_clients")
      .select("id, user_id, profiles(id, email, full_name, role, avatar_url, created_at)")
      .eq("organization_id", id)
      .order("created_at"),
    supabaseAdmin
      .from("projects")
      .select("id, title, status, created_at")
      .eq("organization_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (orgResult.error) {
    return NextResponse.json({ error: orgResult.error.message }, { status: 404 });
  }

  // Flatten clients from the join table
  const clients = (clientsResult.data ?? []).map((oc) => ({
    ...oc.profiles,
    organization_client_id: oc.id,
  }));

  return NextResponse.json({
    organization: orgResult.data,
    clients,
    projects: projectsResult.data ?? [],
  });
}

// PATCH /api/organizations/[id] — rename org
export async function PATCH(
  request,
  { params }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json();
  const { name } = body;

  if (!name?.trim()) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }

  const supabaseAdmin = createAdminClient();

  const { data, error } = await supabaseAdmin
    .from("organizations")
    .update({ name: name.trim() })
    .eq("id", id)
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ organization: data });
}

// DELETE /api/organizations/[id] — delete org if empty
export async function DELETE(
  _request,
  { params }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  const supabaseAdmin = createAdminClient();

  // Check for linked clients or projects
  const [clientsCount, projectsCount] = await Promise.all([
    supabaseAdmin
      .from("organization_clients")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", id),
    supabaseAdmin
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", id),
  ]);

  const totalLinked = (clientsCount.count ?? 0) + (projectsCount.count ?? 0);
  if (totalLinked > 0) {
    return NextResponse.json(
      { error: "Cannot delete organization with linked clients or projects" },
      { status: 400 }
    );
  }

  const { error } = await supabaseAdmin
    .from("organizations")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
