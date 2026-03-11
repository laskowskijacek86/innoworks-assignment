import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth";

// POST /api/organizations/[id]/clients — add client to org (admin only)
export async function POST(
  request,
  { params }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json();
  const { user_id } = body;

  if (!user_id) {
    return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  }

  const supabaseAdmin = createAdminClient();

  // Verify the user is a client
  const { data: targetUser } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", user_id)
    .single();

  if (!targetUser || targetUser.role !== "client") {
    return NextResponse.json(
      { error: "Only client users can be added to organizations" },
      { status: 400 }
    );
  }

  // Check if client is already assigned to another org
  const { data: existing } = await supabaseAdmin
    .from("organization_clients")
    .select("organization_id")
    .eq("user_id", user_id)
    .maybeSingle();

  if (existing && existing.organization_id !== id) {
    return NextResponse.json(
      { error: "This client is already assigned to another organization. Remove them first." },
      { status: 409 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("organization_clients")
    .insert({ organization_id: id, user_id })
    .select("*, profiles(*)")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "Client is already in this organization" },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ client: data }, { status: 201 });
}

// DELETE /api/organizations/[id]/clients — remove client from org (admin only)
export async function DELETE(
  request,
  { params }
) {
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const { id } = await params;
  const body = await request.json();
  const { user_id } = body;

  if (!user_id) {
    return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  }

  const supabaseAdmin = createAdminClient();

  const { error } = await supabaseAdmin
    .from("organization_clients")
    .delete()
    .eq("organization_id", id)
    .eq("user_id", user_id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
