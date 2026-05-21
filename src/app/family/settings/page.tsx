import { createClient } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import {
  getCurrentProfile,
  updateFamilyName,
  regenerateInviteCode,
  signOut,
} from "@/app/actions";

export default async function FamilySettingsPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const profile = await getCurrentProfile();
  if (!profile || !profile.is_admin) redirect("/dashboard");

  // Fetch family data
  const { data: family } = await supabase
    .from("families")
    .select("*")
    .eq("id", profile.family_id)
    .single();

  if (!family) redirect("/dashboard");

  return (
    <div className="min-h-screen p-8">
      <div className="mx-auto max-w-2xl space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <a
              href="/dashboard"
              className="text-sm text-blue-600 hover:underline"
            >
              &larr; Dashboard
            </a>
            <h1 className="mt-1 text-2xl font-bold">Family Settings</h1>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              className="rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-600 dark:hover:bg-zinc-800"
            >
              Sign Out
            </button>
          </form>
        </div>

        {/* Family Name */}
        <div className="rounded-lg border border-zinc-200 p-6 dark:border-zinc-700">
          <h2 className="text-lg font-semibold">Family Name</h2>
          <form action={updateFamilyName} className="mt-3 flex gap-2">
            <input
              name="name"
              type="text"
              defaultValue={family.name}
              required
              className="flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 dark:border-zinc-600 dark:bg-zinc-800"
            />
            <button
              type="submit"
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              Save
            </button>
          </form>
        </div>

        {/* Invite Code */}
        <div className="rounded-lg border border-zinc-200 p-6 dark:border-zinc-700">
          <h2 className="text-lg font-semibold">Invite Code</h2>
          <p className="mt-1 text-sm text-zinc-500">
            Share this code with people you want to add as children (managed
            users). They enter it during signup to join your family.
          </p>
          <div className="mt-3 flex items-center gap-2">
            <code className="flex-1 rounded-md border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm font-mono dark:border-zinc-600 dark:bg-zinc-900">
              {family.invite_code}
            </code>
            <form action={regenerateInviteCode}>
              <button
                type="submit"
                className="rounded-md border border-zinc-300 px-3 py-2 text-sm hover:bg-zinc-100 dark:border-zinc-600 dark:hover:bg-zinc-800"
              >
                Regenerate
              </button>
            </form>
          </div>
        </div>

        {/* Quick Links */}
        <div className="flex gap-4">
          <a
            href="/family/members"
            className="rounded-lg border border-zinc-200 p-4 text-sm hover:border-blue-300 hover:bg-blue-50 dark:border-zinc-700 dark:hover:border-blue-700 dark:hover:bg-blue-950"
          >
            <span className="font-medium">Manage Members</span>
            <span className="ml-2 text-zinc-400">&rarr;</span>
          </a>
        </div>
      </div>
    </div>
  );
}