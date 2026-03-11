"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import ConfirmModal from "@/components/confirm-modal";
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

const ALL_STATUSES = ["brief", "in_production", "review", "delivered"];

const VALID_TABS = ["updates", "files", "members"];

function getTabFromHash() {
  if (typeof window === "undefined") return "updates";
  const hash = window.location.hash.slice(1);
  return VALID_TABS.includes(hash) ? hash : "updates";
}

const TONE_BADGE = {
  on_track: {
    label: "On Track",
    className: "bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300",
  },
  needs_attention: {
    label: "Needs Attention",
    className: "bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300",
  },
  milestone_reached: {
    label: "Milestone Reached",
    className: "bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300",
  },
};

const TONE_OPTIONS = ["on_track", "needs_attention", "milestone_reached"];

export default function ProjectDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const [role, setRole] = useState("client");
  const [project, setProject] = useState(null);
  const [orgClients, setOrgClients] = useState([]);
  const [clientUpdates, setClientUpdates] = useState([]);
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(getTabFromHash);

  function setTab(tab) {
    setActiveTab(tab);
    window.history.replaceState(null, "", `#${tab}`);
  }

  // Ephemeral raw note (never saved to DB)
  const [rawNote, setRawNote] = useState("");
  const [generating, setGenerating] = useState(false);
  const [generatedDraft, setGeneratedDraft] = useState(null);
  const [savingDraft, setSavingDraft] = useState(false);

  // File upload
  const [uploading, setUploading] = useState(false);

  // File toggle
  const [togglingFileId, setTogglingFileId] = useState(null);

  // Members (admin)
  const [allUsers, setAllUsers] = useState([]);
  const [addingMember, setAddingMember] = useState(false);

  // Confirmation modals
  const [deleteUpdateConfirm, setDeleteUpdateConfirm] = useState(null);
  const [removeMemberConfirm, setRemoveMemberConfirm] = useState(null);
  const [unpublishConfirm, setUnpublishConfirm] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadProject = useCallback(async () => {
    const res = await fetch(`/api/projects/${id}`);
    const json = await res.json();
    if (json.project) setProject(json.project);
    if (json.organization_clients) setOrgClients(json.organization_clients);
  }, [id]);

  const loadClientUpdates = useCallback(async () => {
    const res = await fetch(`/api/projects/${id}/client-updates`);
    const json = await res.json();
    if (json.updates) setClientUpdates(json.updates);
  }, [id]);

  const loadFiles = useCallback(async () => {
    const res = await fetch(`/api/projects/${id}/files`);
    const json = await res.json();
    if (json.files) setFiles(json.files);
  }, [id]);

  useEffect(() => {
    async function init() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();

      if (profile) setRole(profile.role);

      await Promise.all([loadProject(), loadClientUpdates(), loadFiles()]);
      setLoading(false);

      // Admin: load all users for member management
      if (profile?.role === "admin") {
        const usersRes = await fetch("/api/admin/users");
        const usersJson = await usersRes.json();
        if (usersJson.users) setAllUsers(usersJson.users);
      }
    }
    init();
  }, [loadProject, loadClientUpdates, loadFiles]);

  // Sync tab from URL hash on browser back/forward
  useEffect(() => {
    function onPopState() {
      setActiveTab(getTabFromHash());
    }
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Realtime: auto-refresh client updates when rows change
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`client-updates-${id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "client_updates",
          filter: `project_id=eq.${id}`,
        },
        () => {
          loadClientUpdates();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, loadClientUpdates]);

  async function handleStatusChange(newStatus) {
    const res = await fetch(`/api/projects/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: newStatus }),
    });
    if (res.ok) loadProject();
  }

  async function handleGenerateUpdate() {
    if (!rawNote.trim()) return;
    setGenerating(true);

    const res = await fetch(`/api/projects/${id}/generate-update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ raw_note: rawNote }),
    });

    const json = await res.json();
    if (json.draft) {
      setGeneratedDraft(json.draft);
    }
    setGenerating(false);
  }

  async function handleSaveDraft() {
    if (!generatedDraft) return;
    setSavingDraft(true);

    const res = await fetch(`/api/projects/${id}/client-updates`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        headline: generatedDraft.headline,
        body: generatedDraft.body,
        status_note: generatedDraft.status_note,
        tone_flag: generatedDraft.tone_flag,
      }),
    });

    if (res.ok) {
      setGeneratedDraft(null);
      setRawNote("");
      loadClientUpdates();
    }
    setSavingDraft(false);
  }

  function handleDiscardDraft() {
    setGeneratedDraft(null);
  }

  async function handlePublishUpdate(updateId) {
    const res = await fetch(`/api/projects/${id}/client-updates`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ update_id: updateId, published: true }),
    });
    if (res.ok) loadClientUpdates();
  }

  async function handleUnpublishUpdate(updateId) {
    setActionLoading(true);
    const res = await fetch(`/api/projects/${id}/client-updates`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ update_id: updateId, published: false }),
    });
    if (res.ok) loadClientUpdates();
    setActionLoading(false);
    setUnpublishConfirm(null);
  }

  async function handleEditUpdate(updateId, fields) {
    const res = await fetch(`/api/projects/${id}/client-updates`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ update_id: updateId, ...fields }),
    });
    if (res.ok) loadClientUpdates();
  }

  async function handleDeleteUpdate(updateId) {
    setActionLoading(true);
    const res = await fetch(`/api/projects/${id}/client-updates`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ update_id: updateId }),
    });
    if (res.ok) loadClientUpdates();
    setActionLoading(false);
    setDeleteUpdateConfirm(null);
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);

    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch(`/api/projects/${id}/files`, {
      method: "POST",
      body: formData,
    });

    if (res.ok) loadFiles();
    setUploading(false);
    e.target.value = "";
  }

  async function handleToggleReady(fileId, ready) {
    setTogglingFileId(fileId);
    const res = await fetch(`/api/projects/${id}/files`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ file_id: fileId, ready_for_client: ready }),
    });
    if (res.ok) await loadFiles();
    setTogglingFileId(null);
  }

  async function handleAddMember(userId) {
    setAddingMember(true);
    const res = await fetch(`/api/projects/${id}/members`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId }),
    });
    if (res.ok) loadProject();
    setAddingMember(false);
  }

  async function handleRemoveMember(userId) {
    setActionLoading(true);
    const res = await fetch(`/api/projects/${id}/members`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId }),
    });
    if (res.ok) loadProject();
    setActionLoading(false);
    setRemoveMemberConfirm(null);
  }

  function formatFileSize(bytes) {
    if (!bytes) return "\u2014";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="py-20 text-center">
        <p className="text-muted-foreground">Project not found.</p>
      </div>
    );
  }

  const isAdminOrCreative = role === "admin" || role === "creative";
  const creativeIds = project.project_creatives.map((m) => m.user_id);

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <button
          onClick={() => router.push("/projects")}
          className="mb-3 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          &larr; Back to Projects
        </button>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">{project.title}</h1>
            {project.organizations?.name && (
              <p className="mt-1 text-muted-foreground">{project.organizations.name}</p>
            )}
            {project.description && (
              <p className="mt-2 text-sm text-muted-foreground">{project.description}</p>
            )}
          </div>

          <div className="flex items-center gap-3">
            {isAdminOrCreative ? (
              <select
                value={project.status}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none"
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>{STATUS_LABELS[s]}</option>
                ))}
              </select>
            ) : (
              <span className={`rounded-full px-3 py-1 text-sm font-medium ${STATUS_COLORS[project.status]}`}>
                {STATUS_LABELS[project.status]}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-6 flex gap-1 border-b border-border">
        <button
          onClick={() => setTab("updates")}
          className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
            activeTab === "updates"
              ? "border-foreground text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Updates
        </button>
        <button
          onClick={() => setTab("files")}
          className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
            activeTab === "files"
              ? "border-foreground text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Files
        </button>
        {role === "admin" && (
          <button
            onClick={() => setTab("members")}
            className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px ${
              activeTab === "members"
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Members
          </button>
        )}
      </div>

      {/* Updates Tab */}
      {activeTab === "updates" && (
        <div className="space-y-8">
          {/* Admin/Creative view: Generate update + Client Updates */}
          {isAdminOrCreative && (
            <>
              {/* Generate update form */}
              {!generatedDraft ? (
                <div className="rounded-lg border border-border bg-card p-4">
                  <label className="mb-2 block text-sm font-medium text-card-foreground">
                    Write Raw Note
                  </label>
                  <textarea
                    value={rawNote}
                    onChange={(e) => setRawNote(e.target.value)}
                    rows={4}
                    className="mb-3 w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground transition-colors focus:border-foreground focus:outline-none resize-none"
                    placeholder="Write your raw, honest production note here... This will NOT be saved."
                  />
                  <button
                    onClick={handleGenerateUpdate}
                    disabled={generating || !rawNote.trim()}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-blue-700 hover:shadow-md active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
                  >
                    {generating ? (
                      <span className="flex items-center gap-2">
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                        Generating...
                      </span>
                    ) : (
                      "Generate Client Update"
                    )}
                  </button>
                </div>
              ) : (
                <div className="rounded-lg border border-blue-200 bg-blue-50/50 dark:border-blue-900 dark:bg-blue-950/30 p-4 space-y-4">
                  <h3 className="text-sm font-semibold text-foreground">Generated Draft</h3>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Headline</label>
                    <input
                      value={generatedDraft.headline}
                      onChange={(e) => setGeneratedDraft({ ...generatedDraft, headline: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Body</label>
                    <textarea
                      value={generatedDraft.body}
                      onChange={(e) => setGeneratedDraft({ ...generatedDraft, body: e.target.value })}
                      rows={4}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none resize-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Status Note</label>
                    <input
                      value={generatedDraft.status_note}
                      onChange={(e) => setGeneratedDraft({ ...generatedDraft, status_note: e.target.value })}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-muted-foreground">Tone</label>
                    <select
                      value={generatedDraft.tone_flag}
                      onChange={(e) => setGeneratedDraft({ ...generatedDraft, tone_flag: e.target.value })}
                      className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none"
                    >
                      {TONE_OPTIONS.map((t) => (
                        <option key={t} value={t}>{TONE_BADGE[t].label}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-2">
                    <button
                      onClick={handleSaveDraft}
                      disabled={savingDraft}
                      className="rounded-lg bg-foreground px-4 py-2 text-sm font-medium text-background transition-opacity hover:opacity-90 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
                    >
                      {savingDraft ? (
                        <span className="flex items-center gap-2">
                          <span className="h-4 w-4 animate-spin rounded-full border-2 border-background/30 border-t-background" />
                          Saving...
                        </span>
                      ) : (
                        "Save as Draft"
                      )}
                    </button>
                    <button
                      onClick={handleDiscardDraft}
                      className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted active:scale-[0.98]"
                    >
                      Discard
                    </button>
                  </div>
                </div>
              )}

              {/* Client Updates */}
              <div>
                <h2 className="mb-3 text-sm font-semibold text-foreground uppercase tracking-wider">
                  Client Updates
                </h2>
                {clientUpdates.length === 0 ? (
                  <div className="rounded-lg border border-border bg-card p-6 text-center">
                    <p className="text-muted-foreground text-sm">No client updates yet. Generate one from a raw note above.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {clientUpdates.map((update) => (
                      <ClientUpdateCard
                        key={update.id}
                        update={update}
                        onPublish={() => handlePublishUpdate(update.id)}
                        onUnpublish={() => setUnpublishConfirm(update.id)}
                        onEdit={(fields) => handleEditUpdate(update.id, fields)}
                        onDelete={() => setDeleteUpdateConfirm(update.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Client view: only published client updates */}
          {role === "client" && (
            <>
              {clientUpdates.length === 0 ? (
                <div className="rounded-lg border border-border bg-card p-8 text-center">
                  <p className="text-muted-foreground">No updates yet.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {clientUpdates.map((update) => (
                    <div key={update.id} className="rounded-lg border border-border bg-card p-5">
                      <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{new Date(update.created_at).toLocaleDateString()}</span>
                      </div>
                      <StructuredUpdateDisplay update={update} />
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* Files Tab */}
      {activeTab === "files" && (
        <div className="space-y-4">
          {isAdminOrCreative && (
            <div className="rounded-lg border border-border bg-card p-4">
              <label className="mb-2 block text-sm font-medium text-card-foreground">
                Upload Deliverable
              </label>
              <input
                type="file"
                onChange={handleFileUpload}
                disabled={uploading}
                className="text-sm text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-foreground file:px-4 file:py-2 file:text-sm file:font-medium file:text-background file:cursor-pointer file:transition-opacity hover:file:opacity-90"
              />
              {uploading && (
                <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
                  <Spinner size="sm" />
                  <span>Uploading...</span>
                </div>
              )}
            </div>
          )}

          {files.length === 0 ? (
            <div className="rounded-lg border border-border bg-card p-8 text-center">
              <p className="text-muted-foreground">No files yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {files.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center justify-between rounded-lg border border-border bg-card p-4 transition-colors hover:bg-muted/20"
                >
                  <div className="min-w-0 flex-1">
                    <a
                      href={file.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium text-foreground hover:underline truncate block"
                    >
                      {file.file_name}
                    </a>
                    <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
                      <span>{formatFileSize(file.file_size)}</span>
                      <span>{new Date(file.created_at).toLocaleDateString()}</span>
                      {role !== "client" && (
                        <span>by {file.profiles?.full_name || "Unknown"}</span>
                      )}
                    </div>
                  </div>

                  <div className="ml-4 flex items-center gap-3">
                    {isAdminOrCreative && (
                      <label className={`flex items-center gap-2 select-none ${togglingFileId === file.id ? "pointer-events-none opacity-60" : "cursor-pointer"}`}>
                        <span className={`text-xs font-medium ${file.ready_for_client ? "text-green-700 dark:text-green-300" : "text-muted-foreground"}`}>
                          {togglingFileId === file.id ? "Updating..." : file.ready_for_client ? "Client ready" : "Internal only"}
                        </span>
                        <button
                          role="switch"
                          aria-checked={file.ready_for_client}
                          disabled={togglingFileId === file.id}
                          onClick={() => handleToggleReady(file.id, !file.ready_for_client)}
                          className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors duration-200 ${
                            file.ready_for_client
                              ? "bg-green-600"
                              : "bg-gray-300 dark:bg-gray-600"
                          }`}
                        >
                          {togglingFileId === file.id ? (
                            <span className="absolute inset-0 flex items-center justify-center">
                              <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                            </span>
                          ) : (
                            <span
                              className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-sm transform transition-transform duration-200 mt-0.5 ${
                                file.ready_for_client ? "translate-x-[18px]" : "translate-x-0.5"
                              }`}
                            />
                          )}
                        </button>
                      </label>
                    )}
                    <a
                      href={file.file_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-all hover:bg-muted hover:shadow-sm active:scale-[0.98]"
                    >
                      Download
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Members Tab (Admin only) */}
      {activeTab === "members" && role === "admin" && (
        <div className="space-y-6">
          {/* Creatives */}
          <div>
            <h2 className="mb-3 text-sm font-semibold text-foreground uppercase tracking-wider">
              Creatives
            </h2>
            <div className="space-y-3">
              {project.project_creatives.length === 0 ? (
                <div className="rounded-lg border border-border bg-card p-8 text-center">
                  <p className="text-muted-foreground">No creatives assigned yet.</p>
                </div>
              ) : (
                project.project_creatives.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-card p-4 transition-colors hover:bg-muted/20"
                  >
                    <div>
                      <p className="text-sm font-medium text-card-foreground">
                        {member.profiles?.full_name || member.profiles?.email || "Unknown"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {member.profiles?.email}
                      </p>
                    </div>
                    <button
                      onClick={() =>
                        setRemoveMemberConfirm({
                          userId: member.user_id,
                          name: member.profiles?.full_name || member.profiles?.email || "this creative",
                        })
                      }
                      className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-red-600 transition-all hover:bg-red-50 hover:border-red-200 dark:text-red-400 dark:hover:bg-red-950 dark:hover:border-red-800 active:scale-[0.98]"
                    >
                      Remove
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Organization Clients (read-only) */}
          {project.organization_id && (
            <div>
              <h2 className="mb-3 text-sm font-semibold text-foreground uppercase tracking-wider">
                Organization Clients
              </h2>
              <p className="mb-3 text-xs text-muted-foreground">
                Clients access this project through the organization. Manage clients from the Organizations page.
              </p>
              <div className="space-y-3">
                {orgClients.length === 0 ? (
                  <div className="rounded-lg border border-border bg-card p-6 text-center">
                    <p className="text-muted-foreground text-sm">No clients in this organization.</p>
                  </div>
                ) : (
                  orgClients.map((oc) => (
                    <div
                      key={oc.id}
                      className="flex items-center justify-between rounded-lg border border-border bg-card p-4"
                    >
                      <div>
                        <p className="text-sm font-medium text-card-foreground">
                          {oc.profiles?.full_name || oc.profiles?.email || "Unknown"}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {oc.profiles?.email}
                        </p>
                      </div>
                      <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900 dark:text-blue-300">
                        Client
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Add creative */}
          <div className="rounded-lg border border-border bg-card p-4">
            <h3 className="mb-3 text-sm font-medium text-card-foreground">Add Creative</h3>
            <div className="space-y-2">
              {allUsers
                .filter((u) => u.role === "creative" && !creativeIds.includes(u.id))
                .map((user) => (
                  <div
                    key={user.id}
                    className="flex items-center justify-between rounded-lg border border-border p-3 transition-colors hover:bg-muted/30"
                  >
                    <div>
                      <p className="text-sm text-foreground">
                        {user.full_name || user.email}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {user.email}
                      </p>
                    </div>
                    <button
                      onClick={() => handleAddMember(user.id)}
                      disabled={addingMember}
                      className="rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background transition-all hover:opacity-90 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
                    >
                      {addingMember ? (
                        <span className="flex items-center gap-1.5">
                          <span className="h-3 w-3 animate-spin rounded-full border-2 border-background/30 border-t-background" />
                          Adding...
                        </span>
                      ) : (
                        "Add"
                      )}
                    </button>
                  </div>
                ))}
              {allUsers.filter((u) => u.role === "creative" && !creativeIds.includes(u.id)).length === 0 && (
                <p className="text-sm text-muted-foreground">All creatives are already assigned.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete update confirmation modal */}
      <ConfirmModal
        open={!!deleteUpdateConfirm}
        title="Delete Update"
        message="Are you sure you want to delete this client update? This action cannot be undone."
        confirmLabel="Delete"
        variant="danger"
        loading={actionLoading}
        onConfirm={() => deleteUpdateConfirm && handleDeleteUpdate(deleteUpdateConfirm)}
        onCancel={() => setDeleteUpdateConfirm(null)}
      />

      {/* Remove member confirmation modal */}
      <ConfirmModal
        open={!!removeMemberConfirm}
        title="Remove Creative"
        message={`Remove "${removeMemberConfirm?.name}" from this project? They will no longer have access.`}
        confirmLabel="Remove"
        variant="danger"
        loading={actionLoading}
        onConfirm={() => removeMemberConfirm && handleRemoveMember(removeMemberConfirm.userId)}
        onCancel={() => setRemoveMemberConfirm(null)}
      />

      {/* Unpublish confirmation modal */}
      <ConfirmModal
        open={!!unpublishConfirm}
        title="Unpublish Update"
        message="This will hide the update from clients. Are you sure?"
        confirmLabel="Unpublish"
        variant="warning"
        loading={actionLoading}
        onConfirm={() => unpublishConfirm && handleUnpublishUpdate(unpublishConfirm)}
        onCancel={() => setUnpublishConfirm(null)}
      />
    </div>
  );
}

// --- Structured Update Display ---

function StructuredUpdateDisplay({ update }) {
  const badge = update.tone_flag ? TONE_BADGE[update.tone_flag] : null;
  return (
    <div className="bg-muted/50 rounded-lg p-3 mb-3 space-y-2">
      {(update.headline || badge) && (
        <div className="flex items-center gap-2">
          {update.headline && (
            <h3 className="text-sm font-bold text-card-foreground">{update.headline}</h3>
          )}
          {badge && (
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${badge.className}`}>
              {badge.label}
            </span>
          )}
        </div>
      )}
      <p className="whitespace-pre-wrap text-sm text-card-foreground">{update.body}</p>
      {update.status_note && (
        <p className="text-xs italic text-muted-foreground">{update.status_note}</p>
      )}
    </div>
  );
}

// --- Client Update Card (admin/creative only) ---

function ClientUpdateCard({ update, onPublish, onUnpublish, onEdit, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [editHeadline, setEditHeadline] = useState(update.headline ?? "");
  const [editBody, setEditBody] = useState(update.body);
  const [editStatusNote, setEditStatusNote] = useState(update.status_note ?? "");
  const [editToneFlag, setEditToneFlag] = useState(update.tone_flag ?? "on_track");

  useEffect(() => {
    setEditHeadline(update.headline ?? "");
    setEditBody(update.body);
    setEditStatusNote(update.status_note ?? "");
    setEditToneFlag(update.tone_flag ?? "on_track");
  }, [update.headline, update.body, update.status_note, update.tone_flag]);

  function handleSaveEdit() {
    onEdit({
      headline: editHeadline,
      body: editBody,
      status_note: editStatusNote,
      tone_flag: editToneFlag,
    });
    setEditing(false);
  }

  return (
    <div className="rounded-lg border border-border bg-card p-4 transition-colors hover:bg-muted/10">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{update.profiles?.full_name || "Unknown"}</span>
          <span>&middot;</span>
          <span>{new Date(update.created_at).toLocaleDateString()}</span>
          {update.published ? (
            <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700 dark:bg-green-900 dark:text-green-300">
              Published
            </span>
          ) : (
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-400">
              Draft
            </span>
          )}
        </div>
      </div>

      {editing && !update.published ? (
        <div className="mb-3 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Headline</label>
            <input
              value={editHeadline}
              onChange={(e) => setEditHeadline(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Body</label>
            <textarea
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              rows={4}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none resize-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Status Note</label>
            <input
              value={editStatusNote}
              onChange={(e) => setEditStatusNote(e.target.value)}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Tone</label>
            <select
              value={editToneFlag}
              onChange={(e) => setEditToneFlag(e.target.value)}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors focus:border-foreground focus:outline-none"
            >
              {TONE_OPTIONS.map((t) => (
                <option key={t} value={t}>{TONE_BADGE[t].label}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleSaveEdit}
              className="rounded-lg bg-foreground px-3 py-1.5 text-xs font-medium text-background transition-opacity hover:opacity-90 active:scale-[0.98]"
            >
              Save
            </button>
            <button
              onClick={() => setEditing(false)}
              className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-muted active:scale-[0.98]"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <StructuredUpdateDisplay update={update} />
      )}

      <div className="flex flex-wrap gap-2">
        {!update.published && !editing && (
          <button
            onClick={() => setEditing(true)}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground transition-all hover:bg-muted hover:shadow-sm active:scale-[0.98]"
          >
            Edit
          </button>
        )}

        {!update.published && (
          <button
            onClick={onPublish}
            className="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-medium text-white transition-all hover:bg-green-700 hover:shadow-md active:scale-[0.98]"
          >
            Publish to Client
          </button>
        )}

        {update.published && (
          <button
            onClick={onUnpublish}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-red-600 transition-all hover:bg-red-50 hover:border-red-200 dark:text-red-400 dark:hover:bg-red-950 dark:hover:border-red-800 active:scale-[0.98]"
          >
            Unpublish
          </button>
        )}

        <button
          onClick={onDelete}
          className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-red-600 transition-all hover:bg-red-50 hover:border-red-200 dark:text-red-400 dark:hover:bg-red-950 dark:hover:border-red-800 active:scale-[0.98] ml-auto"
        >
          Delete
        </button>
      </div>
    </div>
  );
}
