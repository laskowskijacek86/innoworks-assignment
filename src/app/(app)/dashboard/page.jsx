import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import Link from "next/link";

const STATUS_COLORS = {
  brief: "bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300",
  in_production: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  review: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  delivered: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
};

const STATUS_LABELS = {
  brief: "Brief",
  in_production: "In Production",
  review: "Review",
  delivered: "Delivered",
};

export default async function DashboardPage() {
  const supabase = await createClient();
  const supabaseAdmin = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  const role = profile?.role || "client";

  // Fetch projects based on role
  let projects = [];

  if (role === "admin") {
    const { data } = await supabaseAdmin
      .from("projects")
      .select("id, title, organization_id, organizations(*), status, created_at")
      .order("created_at", { ascending: false });
    projects = data ?? [];
  } else if (role === "creative") {
    // Creative: get projects via project_creatives
    const { data: assignments } = await supabaseAdmin
      .from("project_creatives")
      .select("project_id")
      .eq("user_id", user.id);

    const projectIds = (assignments ?? []).map((m) => m.project_id);

    if (projectIds.length > 0) {
      const { data } = await supabaseAdmin
        .from("projects")
        .select("id, title, organization_id, organizations(*), status, created_at")
        .in("id", projectIds)
        .order("created_at", { ascending: false });
      projects = data ?? [];
    }
  } else {
    // Client: get projects via organization_clients → projects by organization_id
    const { data: orgMemberships } = await supabaseAdmin
      .from("organization_clients")
      .select("organization_id")
      .eq("user_id", user.id);

    const orgIds = (orgMemberships ?? []).map((m) => m.organization_id);

    if (orgIds.length > 0) {
      const { data } = await supabaseAdmin
        .from("projects")
        .select("id, title, organization_id, organizations(*), status, created_at")
        .in("organization_id", orgIds)
        .order("created_at", { ascending: false });
      projects = data ?? [];
    }
  }

  const activeProjects = projects.filter((p) => p.status !== "delivered");
  const completedProjects = projects.filter((p) => p.status === "delivered");

  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold text-foreground">Dashboard</h1>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        <div className="rounded-lg border border-border bg-card p-6">
          <p className="text-sm text-muted-foreground">Welcome back</p>
          <p className="mt-1 text-lg font-semibold text-card-foreground">
            {profile?.full_name || "User"}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-6">
          <p className="text-sm text-muted-foreground">Role</p>
          <p className="mt-1 text-lg font-semibold text-card-foreground capitalize">
            {role}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-6">
          <p className="text-sm text-muted-foreground">Active Projects</p>
          <p className="mt-1 text-lg font-semibold text-card-foreground">
            {activeProjects.length}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-6">
          <p className="text-sm text-muted-foreground">Delivered</p>
          <p className="mt-1 text-lg font-semibold text-card-foreground">
            {completedProjects.length}
          </p>
        </div>
      </div>

      {/* Recent projects */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-semibold text-foreground">
          {role === "client" ? "Your Projects" : "Recent Projects"}
        </h2>
        <Link
          href="/projects"
          className="text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          View all &rarr;
        </Link>
      </div>

      {projects.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center">
          <p className="text-muted-foreground">
            {role === "admin"
              ? "No projects yet. Create your first project to get started."
              : "No projects assigned to you yet."}
          </p>
          {role === "admin" && (
            <Link
              href="/projects/new"
              className="mt-3 inline-block rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition-all hover:opacity-90 hover:shadow-md"
            >
              New Project
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.slice(0, 6).map((project) => (
            <Link
              key={project.id}
              href={`/projects/${project.id}`}
              className="group rounded-lg border border-border bg-card p-4 transition-all duration-200 hover:border-foreground/20 hover:shadow-md hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between">
                <h3 className="font-medium text-card-foreground group-hover:text-foreground truncate">
                  {project.title}
                </h3>
                <span
                  className={`ml-2 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_COLORS[project.status]}`}
                >
                  {STATUS_LABELS[project.status]}
                </span>
              </div>
              {project.organizations?.name && (
                <p className="mt-1 text-sm text-muted-foreground">{project.organizations.name}</p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
