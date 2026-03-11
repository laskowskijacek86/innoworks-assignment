"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { AVATARS } from "@/lib/avatars";

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState(null);
  const [fullName, setFullName] = useState("");
  const [selectedAvatar, setSelectedAvatar] = useState("");
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (data) {
        setProfile(data);
        setFullName(data.full_name || "");
        setSelectedAvatar(data.avatar_url || AVATARS[0]);
      }
      setLoading(false);
    }
    load();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccess(false);

    const res = await fetch("/api/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: fullName,
        avatar_url: selectedAvatar,
      }),
    });

    if (res.ok) {
      setSuccess(true);
      router.refresh();
      setTimeout(() => setSuccess(false), 2000);
    }
    setSaving(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-muted-foreground">Loading...</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-bold text-foreground">Profile</h1>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Current avatar + name */}
        <div className="rounded-lg border border-border bg-card p-6">
          <div className="flex items-center gap-4">
            <img
              src={selectedAvatar || AVATARS[0]}
              alt="Avatar"
              className="h-16 w-16 rounded-full"
            />
            <div>
              <p className="font-medium text-card-foreground">
                {profile?.full_name || "User"}
              </p>
              <p className="text-sm text-muted-foreground">{profile?.email}</p>
              <p className="text-xs text-muted-foreground capitalize">
                {profile?.role}
              </p>
            </div>
          </div>
        </div>

        {/* Name */}
        <div className="rounded-lg border border-border bg-card p-6">
          <label className="block text-sm font-medium text-card-foreground mb-2">
            Full Name
          </label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="block w-full rounded-md border border-border bg-background px-3 py-2 text-foreground shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
        </div>

        {/* Avatar picker */}
        <div className="rounded-lg border border-border bg-card p-6">
          <label className="block text-sm font-medium text-card-foreground mb-3">
            Choose Avatar
          </label>
          <div className="grid grid-cols-5 gap-3 sm:grid-cols-10">
            {AVATARS.map((avatar, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSelectedAvatar(avatar)}
                className={`rounded-full transition-all duration-150 ${
                  selectedAvatar === avatar
                    ? "scale-125 shadow-lg opacity-100"
                    : "opacity-60 hover:scale-110 hover:opacity-100"
                }`}
              >
                <img
                  src={avatar}
                  alt={`Avatar ${i + 1}`}
                  className="h-10 w-10 rounded-full"
                />
              </button>
            ))}
          </div>
        </div>

        {/* Save */}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
          {success && (
            <span className="text-sm text-green-600 dark:text-green-400">
              Profile updated!
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
