import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthProfile, isProjectMember } from "@/lib/auth";

// GET /api/projects/[id]/files — list files (role-filtered)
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
    .from("project_files")
    .select("*, profiles(*)")
    .eq("project_id", id)
    .order("created_at", { ascending: false });

  // Clients only see ready files
  if (profile.role === "client") {
    query = query.eq("ready_for_client", true);
  }

  const { data, error } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Generate signed download URLs for each file
  const filesWithUrls = await Promise.all(
    (data ?? []).map(async (file) => {
      // If file_url is a storage path (not a full URL), generate a signed URL
      if (file.file_url && !file.file_url.startsWith("http")) {
        const { data: signedData } = await supabaseAdmin.storage
          .from("project-files")
          .createSignedUrl(file.file_url, 3600); // 1 hour
        return { ...file, file_url: signedData?.signedUrl ?? file.file_url };
      }
      // Legacy full URLs: try to extract path and sign it
      const match = file.file_url?.match(/\/object\/public\/project-files\/(.+)$/);
      if (match) {
        const { data: signedData } = await supabaseAdmin.storage
          .from("project-files")
          .createSignedUrl(match[1], 3600);
        return { ...file, file_url: signedData?.signedUrl ?? file.file_url };
      }
      return file;
    })
  );

  return NextResponse.json({ files: filesWithUrls });
}

// POST /api/projects/[id]/files — upload file (creative/admin only)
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

  const formData = await request.formData();
  const file = formData.get("file");

  if (!file) {
    return NextResponse.json({ error: "File is required" }, { status: 400 });
  }

  // Upload to Supabase Storage
  const fileExt = file.name.split(".").pop();
  const filePath = `${id}/${crypto.randomUUID()}.${fileExt}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from("project-files")
    .upload(filePath, file);

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 500 });
  }

  // Store the storage path — signed URLs are generated at read time
  const { data: fileRecord, error: dbError } = await supabaseAdmin
    .from("project_files")
    .insert({
      project_id: id,
      uploaded_by: profile.id,
      file_name: file.name,
      file_url: filePath,
      file_size: file.size,
    })
    .select("*, profiles(*)")
    .single();

  if (dbError) {
    return NextResponse.json({ error: dbError.message }, { status: 500 });
  }

  return NextResponse.json({ file: fileRecord }, { status: 201 });
}

// PATCH /api/projects/[id]/files — toggle ready_for_client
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
  const { file_id, ready_for_client } = body;

  if (!file_id || ready_for_client === undefined) {
    return NextResponse.json(
      { error: "file_id and ready_for_client are required" },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("project_files")
    .update({ ready_for_client })
    .eq("id", file_id)
    .eq("project_id", id)
    .select("*, profiles(*)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ file: data });
}
