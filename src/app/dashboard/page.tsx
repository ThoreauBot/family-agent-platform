import { createClient } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { signOut, getCurrentProfile, getPendingDemotions, approveDemotion } from "@/app/actions";
import Link from "next/link";

export default async function DashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const profile = await getCurrentProfile();
  if (!profile) {
    // Profile may not exist yet if the user is at the email verification step
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-8">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Check Your Email</h1>
          <p className="mt-2 text-zinc-500">
            Please confirm your email address before continuing.
          </p>
          <form action={signOut} className="mt-4">
            <button
              type="submit"
              className="text-sm text-zinc-400 hover:text-zinc-600 underline"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    );
  }

  const pendingDemotions = await getPendingDemotions();

  const isManager = profile.tier === "manager";
  const isAdmin = profile.is_admin;
  const isParent =
    profile.tier === "manager" &&
    profile.families && // families is joined via the select
    true;

  const tierLabel = profile.tier === "managed" ? "Child" : "Adult";

  return (
    <div className="min-h-screen p-8">
      <div className="mx-auto max-w-3xl space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Dashboard</h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              Welcome, {profile.display_name}
            </p>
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

        {/* Profile Card */}
        <div className="rounded-lg border border-zinc-200 p-6 dark:border-zinc-700">
          <h2 className="text-lg font-semibold">Your Account</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex gap-2">
              <dt className="w-28 text-zinc-500">Name:</dt>
              <dd>{profile.display_name}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-28 text-zinc-500">Email:</dt>
              <dd>{user.email}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-28 text-zinc-500">Tier:</dt>
              <dd>{tierLabel}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-28 text-zinc-500">Family:</dt>
              <dd>{profile.families?.name ?? "Loading..."}</dd>
            </div>
            {isAdmin && (
              <div className="flex gap-2">
                <dt className="w-28 text-zinc-500">Role:</dt>
                <dd className="font-medium text-amber-600">Admin</dd>
              </div>
            )}
          </dl>
        </div>

        {/* Pending Demotions (for the target user) */}
        {pendingDemotions.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 dark:border-amber-800 dark:bg-amber-950">
            <h2 className="text-lg font-semibold text-amber-800 dark:text-amber-200">
              Demotion Request Pending
            </h2>
            <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
              An admin has requested to change your account from Adult to Child.
            </p>
            {pendingDemotions.map((req) => (
              <div key={req.id} className="mt-3 space-y-2">
                {req.impact_summary && (
                  <p className="text-sm text-amber-600 dark:text-amber-400">
                    {req.impact_summary}
                  </p>
                )}
                <form action={approveDemotion}>
                  <input type="hidden" name="request_id" value={req.id} />
                  <button
                    type="submit"
                    className="rounded-md bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
                  >
                    Approve Demotion
                  </button>
                </form>
              </div>
            ))}
          </div>
        )}

        {/* Navigation */}
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Agent Chat — placeholder for Phase 2 */}
          <Link
            href="#"
            className="rounded-lg border border-zinc-200 p-4 transition-colors hover:border-blue-300 hover:bg-blue-50 dark:border-zinc-700 dark:hover:border-blue-700 dark:hover:bg-blue-950"
          >
            <h3 className="font-semibold">Chat with Agent</h3>
            <p className="mt-1 text-sm text-zinc-500">
              {isManager
                ? "Ask questions, get help, or just chat."
                : "Talk to your AI assistant."}
            </p>
            <span className="mt-2 inline-block text-xs text-zinc-400">Coming in Phase 2</span>
          </Link>

          {/* Admin Pages */}
          {isAdmin && (
            <>
              <Link
                href="/family/settings"
                className="rounded-lg border border-zinc-200 p-4 transition-colors hover:border-blue-300 hover:bg-blue-50 dark:border-zinc-700 dark:hover:border-blue-700 dark:hover:bg-blue-950"
              >
                <h3 className="font-semibold">Family Settings</h3>
                <p className="mt-1 text-sm text-zinc-500">
                  Manage family name, invite code, and members.
                </p>
              </Link>
              <Link
                href="/family/members"
                className="rounded-lg border border-zinc-200 p-4 transition-colors hover:border-blue-300 hover:bg-blue-50 dark:border-zinc-700 dark:hover:border-blue-700 dark:hover:bg-blue-950"
              >
                <h3 className="font-semibold">Manage Members</h3>
                <p className="mt-1 text-sm text-zinc-500">
                  Promote, demote, assign parents, and remove members.
                </p>
              </Link>
            </>
          )}
        </div>

        {/* Privacy notice for managed users */}
        {!isManager && (
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm text-zinc-500 dark:border-zinc-700 dark:bg-zinc-900">
            <p>
              Your conversations with the agent are visible to your parents.
              They can review your chat history and check in on your activity.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}