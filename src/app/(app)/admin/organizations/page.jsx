"use client";

import { useState, useEffect, useCallback } from "react";
import ConfirmModal from "@/components/confirm-modal";
import Spinner from "@/components/spinner";

export default function AdminOrganizationsPage() {
  const [orgs, setOrgs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Create form
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);

  // Detail view
  const [selectedOrgId, setSelectedOrgId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Rename
  const [editingName, setEditingName] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  // Add client search
  const [showAddClient, setShowAddClient] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  // Confirmation modals
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [removeClientConfirm, setRemoveClientConfirm] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchOrgs = useCallback(async () => {
    const res = await fetch("/api/organizations");
    const data = await res.json();
    if (!res.ok) {
      setError(data.error);
      setLoading(false);
      return;
    }

    // Fetch detail counts for each org
    const orgsWithCounts = await Promise.all(
      (data.organizations).map(async (org) => {
        const detailRes = await fetch(`/api/organizations/${org.id}`);
        const detailData = await detailRes.json();
        return {
          ...org,
          client_count: detailData.clients?.length ?? 0,
          project_count: detailData.projects?.length ?? 0,
        };
      })
    );

    setOrgs(orgsWithCounts);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchOrgs();
  }, [fetchOrgs]);

  const fetchDetail = async (orgId) => {
    setDetailLoading(true);
    setShowAddClient(false);
    setClientSearch("");
    setSearchResults([]);
    const res = await fetch(`/api/organizations/${orgId}`);
    const data = await res.json();
    if (res.ok) {
      setDetail(data);
      setSelectedOrgId(orgId);
    }
    setDetailLoading(false);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setError(null);

    const res = await fetch("/api/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim() }),
    });
    const data = await res.json();

    if (!res.ok) {
      setError(data.error);
    } else {
      setNewName("");
      fetchOrgs();
    }
    setCreating(false);
  };

  const handleRename = async (orgId) => {
    if (!renameValue.trim()) return;
    setError(null);

    const res = await fetch(`/api/organizations/${orgId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: renameValue.trim() }),
    });
    const data = await res.json();

    if (!res.ok) {
      setError(data.error);
    } else {
      setEditingName(null);
      fetchOrgs();
      if (selectedOrgId === orgId) fetchDetail(orgId);
    }
  };

  const handleDelete = async (orgId) => {
    setActionLoading(true);
    setError(null);
    const res = await fetch(`/api/organizations/${orgId}`, { method: "DELETE" });
    const data = await res.json();

    if (!res.ok) {
      setError(data.error);
    } else {
      if (selectedOrgId === orgId) {
        setSelectedOrgId(null);
        setDetail(null);
      }
      fetchOrgs();
    }
    setActionLoading(false);
    setDeleteConfirm(null);
  };

  const handleSearchClients = async (q) => {
    setClientSearch(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    const res = await fetch(`/api/admin/users/search?q=${encodeURIComponent(q)}&role=client`);
    const data = await res.json();
    if (res.ok) {
      // Filter out clients already in this org
      const existingIds = detail?.clients.map((c) => c.id) ?? [];
      setSearchResults(
        (data.users).filter(
          (u) => !existingIds.includes(u.id)
        )
      );
    }
    setSearching(false);
  };

  const handleAssignClient = async (userId) => {
    setError(null);
    const res = await fetch(`/api/organizations/${selectedOrgId}/clients`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId }),
    });
    const data = await res.json();

    if (!res.ok) {
      setError(data.error);
    } else {
      setClientSearch("");
      setSearchResults([]);
      fetchDetail(selectedOrgId);
      fetchOrgs();
    }
  };

  const handleRemoveClient = async (userId) => {
    setActionLoading(true);
    setError(null);
    const res = await fetch(`/api/organizations/${selectedOrgId}/clients`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ user_id: userId }),
    });
    const data = await res.json();

    if (!res.ok) {
      setError(data.error);
    } else {
      fetchDetail(selectedOrgId);
      fetchOrgs();
    }
    setActionLoading(false);
    setRemoveClientConfirm(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (error === "Unauthorized") {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-red-600">Access denied. Admin only.</p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-foreground">Organizations</h1>
      </div>

      {error && (
        <div className="mb-4 rounded-md bg-red-50 p-3 text-sm text-red-600 dark:bg-red-900/20 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Create org form */}
      <form onSubmit={handleCreate} className="mb-6 flex gap-3">
        <input
          type="text"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New organization name"
          required
          className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-foreground shadow-sm transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={creating}
          className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-all hover:bg-blue-700 hover:shadow-md active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
        >
          {creating ? (
            <span className="flex items-center gap-2">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
              Creating...
            </span>
          ) : (
            "Create"
          )}
        </button>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Org list */}
        <div className="lg:col-span-1">
          <div className="space-y-2">
            {orgs.map((org) => (
              <div
                key={org.id}
                className={`cursor-pointer rounded-lg border p-4 transition-all duration-200 ${
                  selectedOrgId === org.id
                    ? "border-blue-500 bg-blue-50 shadow-sm dark:bg-blue-900/20"
                    : "border-border bg-card hover:border-blue-300 hover:shadow-sm"
                }`}
                onClick={() => fetchDetail(org.id)}
              >
                {editingName === org.id ? (
                  <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="text"
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      className="flex-1 rounded border border-border bg-background px-2 py-1 text-sm text-foreground"
                      autoFocus
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleRename(org.id);
                        if (e.key === "Escape") setEditingName(null);
                      }}
                    />
                    <button
                      onClick={() => handleRename(org.id)}
                      className="rounded bg-blue-600 px-2 py-1 text-xs text-white transition-colors hover:bg-blue-700"
                    >
                      Save
                    </button>
                    <button
                      onClick={() => setEditingName(null)}
                      className="rounded bg-muted px-2 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted/80"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-medium text-card-foreground">{org.name}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {org.client_count} client{org.client_count !== 1 ? "s" : ""} &middot;{" "}
                        {org.project_count} project{org.project_count !== 1 ? "s" : ""}
                      </p>
                    </div>
                    <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => {
                          setEditingName(org.id);
                          setRenameValue(org.name);
                        }}
                        className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        title="Rename"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>
                      {org.client_count === 0 && org.project_count === 0 && (
                        <button
                          onClick={() => setDeleteConfirm({ orgId: org.id, orgName: org.name })}
                          className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-900/30"
                          title="Delete"
                        >
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      )}
                    </div>
                  </div>
                )}
                <p className="mt-1 text-xs text-muted-foreground">
                  Created {new Date(org.created_at).toLocaleDateString()}
                </p>
              </div>
            ))}
            {orgs.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No organizations yet.
              </p>
            )}
          </div>
        </div>

        {/* Detail panel */}
        <div className="lg:col-span-2">
          {detailLoading && (
            <div className="flex items-center justify-center py-20">
              <Spinner />
            </div>
          )}

          {!detailLoading && !detail && (
            <div className="flex items-center justify-center rounded-lg border border-dashed border-border py-20">
              <p className="text-muted-foreground">Select an organization to view details</p>
            </div>
          )}

          {!detailLoading && detail && (
            <div className="space-y-6">
              {/* Clients section */}
              <div className="rounded-lg border border-border bg-card">
                <div className="flex items-center justify-between border-b border-border px-6 py-4">
                  <h2 className="text-lg font-semibold text-card-foreground">
                    Clients ({detail.clients.length})
                  </h2>
                  <button
                    onClick={() => setShowAddClient(!showAddClient)}
                    className="rounded-md bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-all hover:bg-blue-700 hover:shadow-md active:scale-[0.98]"
                  >
                    {showAddClient ? "Cancel" : "Add Client"}
                  </button>
                </div>

                {showAddClient && (
                  <div className="border-b border-border px-6 py-4">
                    <input
                      type="text"
                      value={clientSearch}
                      onChange={(e) => handleSearchClients(e.target.value)}
                      placeholder="Search clients by name or email..."
                      className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground transition-colors focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                      autoFocus
                    />
                    {searching && (
                      <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
                        <Spinner size="sm" />
                        <span>Searching...</span>
                      </div>
                    )}
                    {searchResults.length > 0 && (
                      <div className="mt-2 space-y-1">
                        {searchResults.map((user) => {
                          const inOtherOrg = !!user.organization_name;
                          return (
                            <div
                              key={user.id}
                              className={`flex items-center justify-between rounded-md border border-border px-3 py-2 transition-colors ${inOtherOrg ? "opacity-60" : "hover:bg-muted/50"}`}
                            >
                              <div>
                                <span className="text-sm text-card-foreground">
                                  {user.full_name || user.email}
                                </span>
                                {user.full_name && (
                                  <span className="ml-2 text-xs text-muted-foreground">
                                    {user.email}
                                  </span>
                                )}
                                {inOtherOrg && (
                                  <span className="ml-2 text-xs text-muted-foreground italic">
                                    Already in: {user.organization_name}
                                  </span>
                                )}
                              </div>
                              <button
                                onClick={() => handleAssignClient(user.id)}
                                disabled={inOtherOrg}
                                className="rounded bg-blue-600 px-2 py-1 text-xs text-white transition-colors hover:bg-blue-700 active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
                              >
                                Add
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {clientSearch && !searching && searchResults.length === 0 && (
                      <p className="mt-2 text-xs text-muted-foreground">No matching clients found.</p>
                    )}
                  </div>
                )}

                <div className="divide-y divide-border">
                  {detail.clients.map((client) => (
                    <div key={client.id} className="flex items-center justify-between px-6 py-3 transition-colors hover:bg-muted/30">
                      <div>
                        <span className="text-sm text-card-foreground">
                          {client.full_name || "\u2014"}
                        </span>
                        <span className="ml-3 text-xs text-muted-foreground">{client.email}</span>
                      </div>
                      <button
                        onClick={() =>
                          setRemoveClientConfirm({
                            userId: client.id,
                            name: client.full_name || client.email,
                          })
                        }
                        className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-red-100 hover:text-red-600 dark:hover:bg-red-900/30"
                        title="Remove from organization"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  ))}
                  {detail.clients.length === 0 && (
                    <p className="px-6 py-4 text-sm text-muted-foreground">No clients assigned.</p>
                  )}
                </div>
              </div>

              {/* Projects section */}
              <div className="rounded-lg border border-border bg-card">
                <div className="border-b border-border px-6 py-4">
                  <h2 className="text-lg font-semibold text-card-foreground">
                    Projects ({detail.projects.length})
                  </h2>
                </div>
                <div className="divide-y divide-border">
                  {detail.projects.map((project) => (
                    <div key={project.id} className="flex items-center justify-between px-6 py-3 transition-colors hover:bg-muted/30">
                      <span className="text-sm text-card-foreground">{project.title}</span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        project.status === "delivered"
                          ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                          : project.status === "review"
                          ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400"
                          : project.status === "in_production"
                          ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
                          : "bg-gray-100 text-gray-800 dark:bg-gray-900/30 dark:text-gray-400"
                      }`}>
                        {project.status.replace("_", " ")}
                      </span>
                    </div>
                  ))}
                  {detail.projects.length === 0 && (
                    <p className="px-6 py-4 text-sm text-muted-foreground">No projects yet.</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Delete organization confirmation modal */}
      <ConfirmModal
        open={!!deleteConfirm}
        title="Delete Organization"
        message={`Are you sure you want to delete "${deleteConfirm?.orgName}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={actionLoading}
        onConfirm={() => deleteConfirm && handleDelete(deleteConfirm.orgId)}
        onCancel={() => setDeleteConfirm(null)}
      />

      {/* Remove client confirmation modal */}
      <ConfirmModal
        open={!!removeClientConfirm}
        title="Remove Client"
        message={`Remove "${removeClientConfirm?.name}" from this organization? They will lose access to all projects under this org.`}
        confirmLabel="Remove"
        variant="danger"
        loading={actionLoading}
        onConfirm={() => removeClientConfirm && handleRemoveClient(removeClientConfirm.userId)}
        onCancel={() => setRemoveClientConfirm(null)}
      />
    </div>
  );
}
