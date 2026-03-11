import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthProfile, isProjectMember } from "@/lib/auth";

// GET /api/projects/[id]/client-updates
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

  let query = supabaseAdmin
    .from("client_updates")
    .select("*, profiles(*)")
    .eq("project_id", id)
    .order("created_at", { ascending: false });

  // Clients only see published updates
  if (profile.role === "client") {
    query = query.eq("published", true);
  }

  const { data, error } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ updates: data });
}

// POST /api/projects/[id]/client-updates — create update (admin/creative)
export async function POST(
  request,
  { params }
) {
  const { id } = await params;
  const profile = await getAuthProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (profile.role === "client") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const supabaseAdmin = createAdminClient();

  if (profile.role === "creative") {
    const isMember = await isProjectMember(supabaseAdmin, id, profile);
    if (!isMember) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const body = await request.json();
  const { headline, body: updateBody, status_note, tone_flag } = body;

  if (!updateBody) {
    return NextResponse.json({ error: "body is required" }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin
    .from("client_updates")
    .insert({
      project_id: id,
      author_id: profile.id,
      headline: headline || null,
      body: updateBody,
      status_note: status_note || null,
      tone_flag: tone_flag || null,
    })
    .select("*, profiles(*)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ update: data }, { status: 201 });
}

// PATCH /api/projects/[id]/client-updates — update (admin/creative)
export async function PATCH(
  request,
  { params }
) {
  const { id } = await params;
  const profile = await getAuthProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (profile.role === "client") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const supabaseAdmin = createAdminClient();

  if (profile.role === "creative") {
    const isMember = await isProjectMember(supabaseAdmin, id, profile);
    if (!isMember) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const body = await request.json();
  const { update_id, headline, body: updateBody, status_note, tone_flag, published } = body;

  if (!update_id) {
    return NextResponse.json({ error: "update_id is required" }, { status: 400 });
  }

  const updates = { updated_at: new Date().toISOString() };
  if (headline !== undefined) updates.headline = headline;
  if (updateBody !== undefined) updates.body = updateBody;
  if (status_note !== undefined) updates.status_note = status_note;
  if (tone_flag !== undefined) updates.tone_flag = tone_flag;
  if (published !== undefined) updates.published = published;

  const { data, error } = await supabaseAdmin
    .from("client_updates")
    .update(updates)
    .eq("id", update_id)
    .eq("project_id", id)
    .select("*, profiles(*)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ update: data });
}

// DELETE /api/projects/[id]/client-updates — delete (admin any, creative own)
export async function DELETE(
  request,
  { params }
) {
  const { id } = await params;
  const profile = await getAuthProfile();
  if (!profile) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (profile.role === "client") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
  }

  const supabaseAdmin = createAdminClient();

  if (profile.role === "creative") {
    const isMember = await isProjectMember(supabaseAdmin, id, profile);
    if (!isMember) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const body = await request.json();
  const { update_id } = body;

  if (!update_id) {
    return NextResponse.json({ error: "update_id is required" }, { status: 400 });
  }

  let query = supabaseAdmin
    .from("client_updates")
    .delete()
    .eq("id", update_id)
    .eq("project_id", id);

  if (profile.role === "creative") {
    query = query.eq("author_id", profile.id);
  }

  const { error } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}
