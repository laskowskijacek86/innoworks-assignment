import { createClient } from "@/lib/supabase/server";

export async function getAuthProfile() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  return profile;
}

export async function requireAdmin() {
  const profile = await getAuthProfile();
  if (!profile || profile.role !== "admin") return null;
  return profile;
}

/**
 * Check if a user has access to a project:
 * - Admin → always true
 * - Creative → check project_creatives
 * - Client → check organization_clients joined with projects.organization_id
 */
export async function isProjectMember(
  supabaseAdmin,
  projectId,
  profile
) {
  if (profile.role === "admin") return true;

  if (profile.role === "creative") {
    const { data } = await supabaseAdmin
      .from("project_creatives")
      .select("id")
      .eq("project_id", projectId)
      .eq("user_id", profile.id)
      .single();
    return !!data;
  }

  if (profile.role === "client") {
    // Get the project's organization_id
    const { data: project } = await supabaseAdmin
      .from("projects")
      .select("organization_id")
      .eq("id", projectId)
      .single();

    if (!project?.organization_id) return false;

    const { data } = await supabaseAdmin
      .from("organization_clients")
      .select("id")
      .eq("organization_id", project.organization_id)
      .eq("user_id", profile.id)
      .single();
    return !!data;
  }

  return false;
}
