import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/auth";

// POST /api/projects/[id]/members — assign creative (admin only)
export async function POST(
  request,
  { params }
) {
  const { id } = await params;
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await request.json();
  const { user_id } = body;

  if (!user_id) {
    return NextResponse.json(
      { error: "user_id is required" },
      { status: 400 }
    );
  }

  const supabaseAdmin = createAdminClient();

  // Verify the user is a creative
  const { data: targetUser } = await supabaseAdmin
    .from("profiles")
    .select("role")
    .eq("id", user_id)
    .single();

  if (!targetUser || targetUser.role !== "creative") {
    return NextResponse.json(
      { error: "Only creative users can be added to projects" },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("project_creatives")
    .insert({ project_id: id, user_id })
    .select("*, profiles(*)")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "User is already a member of this project" },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ member: data }, { status: 201 });
}

// DELETE /api/projects/[id]/members — remove creative (admin only)
export async function DELETE(
  request,
  { params }
) {
  const { id } = await params;
  const admin = await requireAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const body = await request.json();
  const { user_id } = body;

  if (!user_id) {
    return NextResponse.json({ error: "user_id is required" }, { status: 400 });
  }

  const supabaseAdmin = createAdminClient();

  const { error } = await supabaseAdmin
    .from("project_creatives")
    .delete()
    .eq("project_id", id)
    .eq("user_id", user_id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}
