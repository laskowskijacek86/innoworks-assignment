"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import Spinner from "@/components/spinner";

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

export default function ProjectsPage() {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [role, setRole] = useState("client");

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profile) setRole(profile.role);

      const res = await fetch("/api/projects");
      const json = await res.json();
      if (json.projects) setProjects(json.projects);
      setLoading(false);
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Projects</h1>
        {role === "admin" && (
          <Link
            href="/projects/new"
            className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition-all hover:opacity-90 hover:shadow-md active:scale-[0.98]"
          >
            New Project
          </Link>
        )}
      </div>

      {projects.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-12 text-center">
          <p className="text-muted-foreground">
            {role === "admin"
              ? "No projects yet. Create your first project to get started."
              : "No projects assigned to you yet."}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => {
            const creatives = project.project_creatives;

            return (
              <Link
                key={project.id}
                href={`/projects/${project.id}`}
                className="group rounded-lg border border-border bg-card p-5 transition-all duration-200 hover:border-foreground/20 hover:shadow-md hover:-translate-y-0.5"
              >
                <div className="mb-3 flex items-start justify-between">
                  <h3 className="font-semibold text-card-foreground group-hover:text-foreground">
                    {project.title}
                  </h3>
                  <span
                    className={`ml-2 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[project.status]}`}
                  >
                    {STATUS_LABELS[project.status]}
                  </span>
                </div>

                {project.organizations?.name && (
                  <p className="mb-2 text-sm text-muted-foreground">
                    {project.organizations.name}
                  </p>
                )}

                {project.description && (
                  <p className="mb-3 line-clamp-2 text-sm text-muted-foreground">
                    {project.description}
                  </p>
                )}

                {role !== "client" && creatives.length > 0 && (
                  <div className="flex gap-4 text-xs text-muted-foreground">
                    <span>{creatives.length} creative{creatives.length !== 1 ? "s" : ""}</span>
                  </div>
                )}

                <p className="mt-3 text-xs text-muted-foreground">
                  {new Date(project.created_at).toLocaleDateString()}
                </p>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
