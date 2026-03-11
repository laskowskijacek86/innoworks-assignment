import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthProfile, isProjectMember } from "@/lib/auth";
import { polishNote } from "@/lib/gemini";

// POST /api/projects/[id]/generate-update — AI polish a raw note (ephemeral, no DB write)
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

  // Check membership for creatives
  if (profile.role === "creative") {
    const isMember = await isProjectMember(supabaseAdmin, id, profile);
    if (!isMember) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }

  const body = await request.json();
  const { raw_note } = body;

  if (!raw_note?.trim()) {
    return NextResponse.json({ error: "raw_note is required" }, { status: 400 });
  }

  try {
    const polished = await polishNote(raw_note);
    return NextResponse.json({ draft: polished });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate update";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
