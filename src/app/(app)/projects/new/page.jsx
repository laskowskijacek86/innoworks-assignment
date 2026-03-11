"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";

export default function NewProjectPage() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [organizationId, setOrganizationId] = useState("");
  const [organizations, setOrganizations] = useState([]);
  const [newOrgName, setNewOrgName] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("brief");
  const [selectedCreatives, setSelectedCreatives] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadOrgs() {
      const res = await fetch("/api/organizations");
      const json = await res.json();
      if (json.organizations) setOrganizations(json.organizations);
    }
    loadOrgs();
  }, []);

  function removeCreative(id) {
    setSelectedCreatives((prev) => prev.filter((u) => u.id !== id));
  }

  async function handleCreateOrg() {
    if (!newOrgName.trim()) return;
    setCreatingOrg(true);
    const res = await fetch("/api/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newOrgName.trim() }),
    });
    const json = await res.json();
    if (json.organization) {
      setOrganizations((prev) => [...prev, json.organization]);
      setOrganizationId(json.organization.id);
      setNewOrgName("");
    }
    setCreatingOrg(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSaving(true);

    const member_ids = selectedCreatives.map((u) => u.id);

    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, organization_id: organizationId || undefined, description, status, member_ids }),
    });

    const json = await res.json();
    setSaving(false);

    if (!res.ok) {
      setError(json.error || "Failed to create project");
      return;
    }

    router.push(`/projects/${json.project.id}`);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-bold text-foreground">New Project</h1>

      <form onSubmit={handleSubmit} className="space-y-6">
        {error && (
          <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600 dark:bg-red-950 dark:text-red-400">
            {error}
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Project Title *
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
            placeholder="e.g. Brand Refresh for Acme Corp"
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Client Organization
          </label>
          <select
            value={organizationId}
            onChange={(e) => setOrganizationId(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:border-foreground focus:outline-none"
          >
            <option value="">None</option>
            {organizations.map((org) => (
              <option key={org.id} value={org.id}>{org.name}</option>
            ))}
          </select>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newOrgName}
              onChange={(e) => setNewOrgName(e.target.value)}
              className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
              placeholder="Or create new org..."
            />
            <button
              type="button"
              onClick={handleCreateOrg}
              disabled={creatingOrg || !newOrgName.trim()}
              className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground transition-all hover:bg-muted active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
            >
              {creatingOrg ? (
                <span className="flex items-center gap-1.5">
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-foreground/30 border-t-foreground" />
                  Adding...
                </span>
              ) : (
                "Add"
              )}
            </button>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Description
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none resize-none"
            placeholder="Brief description of the project scope..."
          />
        </div>

        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Initial Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground focus:border-foreground focus:outline-none"
          >
            <option value="brief">Brief</option>
            <option value="in_production">In Production</option>
            <option value="review">Review</option>
            <option value="delivered">Delivered</option>
          </select>
        </div>

        {/* Assign Creatives */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Assign Creatives
          </label>
          <UserSearchInput
            role="creative"
            selected={selectedCreatives}
            onSelect={(user) => setSelectedCreatives((prev) => [...prev, user])}
            onRemove={removeCreative}
          />
        </div>

        <div className="flex gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-foreground px-5 py-2.5 text-sm font-medium text-background transition-all hover:opacity-90 hover:shadow-md active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none"
          >
            {saving ? (
              <span className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-background/30 border-t-background" />
                Creating...
              </span>
            ) : (
              "Create Project"
            )}
          </button>
          <button
            type="button"
            onClick={() => router.back()}
            className="rounded-lg border border-border px-5 py-2.5 text-sm font-medium text-foreground transition-all hover:bg-muted active:scale-[0.98]"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

function UserSearchInput({ role, selected, onSelect, onRemove }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [showResults, setShowResults] = useState(false);
  const debounceRef = useRef(null);
  const containerRef = useRef(null);

  const selectedIds = selected.map((u) => u.id);

  const search = useCallback(
    async (q) => {
      if (!q.trim()) {
        setResults([]);
        return;
      }
      const res = await fetch(
        `/api/admin/users/search?q=${encodeURIComponent(q)}&role=${role}`
      );
      const json = await res.json();
      if (json.users) setResults(json.users);
    },
    [role]
  );

  function handleChange(value) {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => search(value), 300);
  }

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setShowResults(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredResults = results.filter((u) => !selectedIds.includes(u.id));

  return (
    <div ref={containerRef} className="relative">
      {/* Selected chips */}
      {selected.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {selected.map((user) => (
            <span
              key={user.id}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted/80"
            >
              {user.full_name || user.email}
              <button
                type="button"
                onClick={() => onRemove(user.id)}
                className="ml-1 text-muted-foreground transition-colors hover:text-red-500"
              >
                &times;
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search input */}
      <input
        type="text"
        value={query}
        onChange={(e) => handleChange(e.target.value)}
        onFocus={() => setShowResults(true)}
        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-foreground focus:outline-none"
        placeholder={`Search ${role}s by name or email...`}
      />

      {/* Results dropdown */}
      {showResults && filteredResults.length > 0 && (
        <div className="absolute z-10 mt-1 w-full rounded-lg border border-border bg-card shadow-lg max-h-48 overflow-y-auto">
          {filteredResults.map((user) => (
            <button
              key={user.id}
              type="button"
              onClick={() => {
                onSelect(user);
                setQuery("");
                setResults([]);
              }}
              className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-muted transition-colors"
            >
              <div>
                <p className="text-sm text-foreground">{user.full_name || user.email}</p>
                <p className="text-xs text-muted-foreground">{user.email}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {showResults && query.trim() && filteredResults.length === 0 && results.length === 0 && (
        <div className="absolute z-10 mt-1 w-full rounded-lg border border-border bg-card shadow-lg p-3">
          <p className="text-sm text-muted-foreground">No {role}s found</p>
        </div>
      )}
    </div>
  );
}
