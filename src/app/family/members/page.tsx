import { createClient } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import {
  getCurrentProfile,
  getFamilyMembers,
  getPendingDemotions,
  promoteUser,
  initiateDemotion,
  cancelDemotion,
  assignParent,
  removeParent,
  removeMember,
  signOut,
} from "@/app/actions";

export default async function MembersPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const profile = await getCurrentProfile();
  if (!profile || !profile.is_admin) redirect("/dashboard");

  const { members, assignments } = await getFamilyMembers();
  const pendingDemotions = await getPendingDemotions();

  // Build a lookup for parent/child assignments
  const assignmentsByParent = new Map<string, string[]>();
  const assignmentsByChild = new Map<string, string[]>();
  for (const a of assignments) {
    const existing = assignmentsByParent.get(a.parent_id) ?? [];
    existing.push(a.child_id);
    assignmentsByParent.set(a.parent_id, existing);

    const childExisting = assignmentsByChild.get(a.child_id) ?? [];
    childExisting.push(a.parent_id);
    assignmentsByChild.set(a.child_id, childExisting);
  }

  const tierLabel = (tier: string) => (tier === "managed" ? "Child" : "Adult");
  const roleLabel = (m: (typeof members)[0]) =>
    m.is_creator ? "Creator" : m.is_admin ? "Admin" : "Member";

  return (
    <div className="min-h-screen p-8">
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <a
              href="/dashboard"
              className="text-sm text-blue-600 hover:underline"
            >
              &larr; Dashboard
            </a>
            <h1 className="mt-1 text-2xl font-bold">Manage Members</h1>
            <p className="text-sm text-zinc-500">
              {members.length} member{members.length !== 1 ? "s" : ""} in your
              family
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

        {/* Member List */}
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-700">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50 text-left dark:border-zinc-700 dark:bg-zinc-900">
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Tier</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Children / Parents</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  const children = assignmentsByParent.get(m.id) ?? [];
                  const parents = assignmentsByChild.get(m.id) ?? [];
                  const childNames = children
                    .map((cid) => members.find((mm) => mm.id === cid))
                    .filter(Boolean)
                    .map((c) => c!.display_name);
                  const parentNames = parents
                    .map((pid) => members.find((mm) => mm.id === pid))
                    .filter(Boolean)
                    .map((p) => p!.display_name);

                  const hasPendingDemotion = pendingDemotions.some(
                    (r) => r.user_id === m.id && r.status === "pending",
                  );

                  // Determine actions allowed
                  const canPromote =
                    m.tier === "managed";
                  const canDemote =
                    m.tier === "manager" && !m.is_creator && !hasPendingDemotion;
                  const canRemove = !m.is_admin && !m.is_creator;

                  return (
                    <tr
                      key={m.id}
                      className="border-b border-zinc-200 last:border-0 dark:border-zinc-700"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium">{m.display_name}</div>
                        <div className="text-xs text-zinc-400">{m.id.slice(0, 8)}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                            m.tier === "manager"
                              ? "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200"
                              : "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                          }`}
                        >
                          {tierLabel(m.tier)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-500">
                        {roleLabel(m)}
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-500">
                        {m.tier === "manager" && childNames.length > 0 && (
                          <div>
                            <span className="font-medium">Children:</span>{" "}
                            {childNames.join(", ")}
                          </div>
                        )}
                        {m.tier === "managed" && parentNames.length > 0 && (
                          <div>
                            <span className="font-medium">Parents:</span>{" "}
                            {parentNames.join(", ")}
                          </div>
                        )}
                        {((m.tier === "manager" && childNames.length === 0) ||
                          (m.tier === "managed" && parentNames.length === 0)) && (
                          <span className="text-zinc-400">None</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {/* Promote */}
                          {canPromote && (
                            <form action={promoteUser}>
                              <input
                                type="hidden"
                                name="user_id"
                                value={m.id}
                              />
                              <button
                                type="submit"
                                className="rounded bg-green-100 px-2 py-1 text-xs font-medium text-green-800 hover:bg-green-200 dark:bg-green-900 dark:text-green-200 dark:hover:bg-green-800"
                              >
                                Promote to Adult
                              </button>
                            </form>
                          )}

                          {/* Initiate Demotion */}
                          {canDemote && (
                            <form action={initiateDemotion}>
                              <input
                                type="hidden"
                                name="user_id"
                                value={m.id}
                              />
                              <button
                                type="submit"
                                className="rounded bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-200 dark:bg-amber-900 dark:text-amber-200 dark:hover:bg-amber-800"
                              >
                                Demote to Child
                              </button>
                            </form>
                          )}

                          {/* Pending Demotion */}
                          {hasPendingDemotion && (
                            <span className="inline-block rounded bg-amber-50 px-2 py-1 text-xs text-amber-600 dark:bg-amber-950 dark:text-amber-400">
                              Pending approval
                            </span>
                          )}

                          {/* Remove */}
                          {canRemove && (
                            <form
                              action={removeMember}
                              onSubmit={(e) => {
                                if (
                                  !confirm(
                                    `Remove ${m.display_name} from the family?`,
                                  )
                                )
                                  e.preventDefault();
                              }}
                            >
                              <input
                                type="hidden"
                                name="user_id"
                                value={m.id}
                              />
                              <button
                                type="submit"
                                className="rounded bg-red-100 px-2 py-1 text-xs font-medium text-red-800 hover:bg-red-200 dark:bg-red-900 dark:text-red-200 dark:hover:bg-red-800"
                              >
                                Remove
                              </button>
                            </form>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pending Demotions */}
        {pendingDemotions.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-6 dark:border-amber-800 dark:bg-amber-950">
            <h2 className="text-lg font-semibold text-amber-800 dark:text-amber-200">
              Pending Demotion Requests
            </h2>
            <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
              These managers need to approve their own demotion.
            </p>
            <ul className="mt-3 space-y-2">
              {pendingDemotions.map((req) => {
                const targetUser = members.find((m) => m.id === req.user_id);
                return (
                  <li
                    key={req.id}
                    className="flex items-center justify-between rounded-md border border-amber-200 bg-white p-3 dark:border-amber-700 dark:bg-zinc-900"
                  >
                    <div>
                      <span className="font-medium">
                        {targetUser?.display_name ?? "Unknown"}
                      </span>
                      {req.impact_summary && (
                        <p className="mt-0.5 text-xs text-zinc-500">
                          {req.impact_summary}
                        </p>
                      )}
                    </div>
                    <form action={cancelDemotion}>
                      <input
                        type="hidden"
                        name="request_id"
                        value={req.id}
                      />
                      <button
                        type="submit"
                        className="rounded border border-zinc-300 px-3 py-1 text-xs hover:bg-zinc-100 dark:border-zinc-600 dark:hover:bg-zinc-800"
                      >
                        Cancel Request
                      </button>
                    </form>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Parent/Child Assignment */}
        <div className="rounded-lg border border-zinc-200 p-6 dark:border-zinc-700">
          <h2 className="text-lg font-semibold">
            Assign Parents to Children
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Link adult accounts to child accounts so parents can view their
            children&apos;s chat activity.
          </p>

          <div className="mt-4 space-y-4">
            {/* Assign new parent/child */}
            <div className="rounded-md border border-zinc-200 p-4 dark:border-zinc-700">
              <h3 className="text-sm font-medium">New Assignment</h3>
              <form action={assignParent} className="mt-2 flex flex-wrap gap-2">
                <select
                  name="parent_id"
                  required
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800"
                >
                  <option value="">Select parent...</option>
                  {members
                    .filter((m) => m.tier === "manager")
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.display_name}
                      </option>
                    ))}
                </select>
                <select
                  name="child_id"
                  required
                  className="rounded-md border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-600 dark:bg-zinc-800"
                >
                  <option value="">Select child...</option>
                  {members
                    .filter((m) => m.tier === "managed")
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.display_name}
                      </option>
                    ))}
                </select>
                <button
                  type="submit"
                  className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  Assign
                </button>
              </form>
            </div>

            {/* Current assignments */}
            {assignments.length > 0 ? (
              <div className="space-y-2">
                <h3 className="text-sm font-medium">Current Assignments</h3>
                {assignments.map((a) => {
                  const parent = members.find((m) => m.id === a.parent_id);
                  const child = members.find((m) => m.id === a.child_id);
                  return (
                    <div
                      key={`${a.parent_id}-${a.child_id}`}
                      className="flex items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-4 py-2 dark:border-zinc-700 dark:bg-zinc-900"
                    >
                      <span className="text-sm">
                        <span className="font-medium">
                          {parent?.display_name ?? "Unknown"}
                        </span>{" "}
                        &rarr;{" "}
                        <span className="font-medium">
                          {child?.display_name ?? "Unknown"}
                        </span>
                      </span>
                      <form action={removeParent}>
                        <input
                          type="hidden"
                          name="parent_id"
                          value={a.parent_id}
                        />
                        <input
                          type="hidden"
                          name="child_id"
                          value={a.child_id}
                        />
                        <button
                          type="submit"
                          className="text-xs text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      </form>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="mt-2 text-sm text-zinc-400">
                No parent/child assignments yet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}