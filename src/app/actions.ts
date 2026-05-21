"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";

// ============================================================
// AUTH
// ============================================================

export async function signUp(formData: FormData) {
  const supabase = await createClient();

  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  const displayName = String(formData.get("display_name") ?? "");
  const inviteCode = String(formData.get("invite_code") ?? "").trim();

  if (!email || !password || !displayName) {
    return { error: "Email, password, and display name are required." };
  }

  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: {
        display_name: displayName,
        invite_code: inviteCode || null,
      },
    },
  });

  if (error) return { error: error.message };

  return {
    success: true,
    message: "Check your email for a confirmation link.",
  };
}

export async function signIn(formData: FormData) {
  const supabase = await createClient();

  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Email and password are required." };
  }

  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) return { error: error.message };

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/login");
}

// ============================================================
// PROFILE LOOKUP
// ============================================================

export async function getCurrentProfile() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*, families(*)")
    .eq("id", user.id)
    .single();

  return profile;
}

// ============================================================
// FAMILY MANAGEMENT (admin only)
// ============================================================

export async function updateFamilyName(formData: FormData) {
  const supabase = await createClient();
  const name = String(formData.get("name") ?? "").trim();

  if (!name) return { error: "Family name is required." };

  const profile = await getCurrentProfile();
  if (!profile || !profile.is_admin) return { error: "Not authorized." };

  const { error } = await supabase
    .from("families")
    .update({ name })
    .eq("id", profile.family_id);

  if (error) return { error: error.message };

  revalidatePath("/family/settings");
  return { success: true };
}

export async function regenerateInviteCode() {
  const supabase = await createClient();
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_admin) return { error: "Not authorized." };

  const code = Array.from({ length: 12 }, () =>
    "abcdefghijklmnopqrstuvwxyz0123456789".charAt(
      Math.floor(Math.random() * 36),
    ),
  ).join("");

  const { error } = await supabase
    .from("families")
    .update({ invite_code: code })
    .eq("id", profile.family_id);

  if (error) return { error: error.message };

  revalidatePath("/family/settings");
  return { success: true, invite_code: code };
}

// ============================================================
// MEMBER MANAGEMENT (admin only)
// ============================================================

export async function getFamilyMembers() {
  const supabase = await createClient();
  const profile = await getCurrentProfile();
  if (!profile) return [];

  const { data: members } = await supabase
    .from("profiles")
    .select("*")
    .eq("family_id", profile.family_id)
    .order("created_at", { ascending: true });

  // Get parent/child assignments
  const { data: assignments } = await supabase
    .from("parent_children")
    .select("*")
    .in(
      "parent_id",
      (members ?? []).map((m) => m.id),
    );

  return { members: members ?? [], assignments: assignments ?? [] };
}

export async function promoteUser(formData: FormData) {
  const supabase = await createClient();
  const userId = String(formData.get("user_id") ?? "");
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_admin) return { error: "Not authorized." };

  const { error } = await supabase
    .from("profiles")
    .update({ tier: "manager" })
    .eq("id", userId)
    .eq("family_id", profile.family_id);

  if (error) return { error: error.message };

  // If the user was in managed tier, they get no permissions automatically.
  // An admin can optionally make them admin too via a separate action.
  revalidatePath("/family/members");
  return { success: true };
}

export async function initiateDemotion(formData: FormData) {
  const supabase = await createClient();
  const userId = String(formData.get("user_id") ?? "");
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_admin) return { error: "Not authorized." };

  // Check: cannot demote family creator
  const { data: target } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (!target) return { error: "User not found." };
  if (target.is_creator) return { error: "Cannot demote the family creator." };
  if (target.tier !== "manager") return { error: "User is not a manager." };

  // Check if target is sole parent for any child
  const { data: children } = await supabase
    .from("parent_children")
    .select("child_id")
    .eq("parent_id", userId);

  let impact = null;
  if (children && children.length > 0) {
    // Check for each child if the target is the ONLY parent
    for (const row of children) {
      const { count } = await supabase
        .from("parent_children")
        .select("*", { count: "exact", head: true })
        .eq("child_id", row.child_id);

      if (count === 1) {
        return {
          error:
            "Cannot demote: this user is the only parent for one or more children.",
          soleParent: true,
        };
      }
    }
    impact = `This user has ${children.length} child(ren) who will lose a parent. Another parent is still assigned for each child.`;
  }

  // Create demotion request
  const { error } = await supabase.from("demotion_requests").insert({
    user_id: userId,
    initiated_by: profile.id,
    impact_summary: impact,
  });

  if (error) return { error: error.message };

  revalidatePath("/family/members");
  return { success: true, impact };
}

export async function approveDemotion(formData: FormData) {
  const supabase = await createClient();
  const requestId = String(formData.get("request_id") ?? "");

  // Get the request to verify ownership
  const { data: request } = await supabase
    .from("demotion_requests")
    .select("*")
    .eq("id", requestId)
    .single();

  if (!request) return { error: "Request not found." };

  const profile = await getCurrentProfile();
  if (!profile || profile.id !== request.user_id) {
    return { error: "Not authorized." };
  }

  if (request.status !== "pending") return { error: "Request is not pending." };

  // Update the profile tier
  const { error: updateError } = await supabase
    .from("profiles")
    .update({ tier: "managed", is_admin: false })
    .eq("id", request.user_id);

  if (updateError) return { error: updateError.message };

  // Approve the request
  const { error: reqError } = await supabase
    .from("demotion_requests")
    .update({ status: "approved", updated_at: new Date().toISOString() })
    .eq("id", requestId);

  if (reqError) return { error: reqError.message };

  revalidatePath("/family/members");
  return { success: true };
}

export async function cancelDemotion(formData: FormData) {
  const supabase = await createClient();
  const requestId = String(formData.get("request_id") ?? "");
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_admin) return { error: "Not authorized." };

  const { error } = await supabase
    .from("demotion_requests")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("id", requestId);

  if (error) return { error: error.message };

  revalidatePath("/family/members");
  return { success: true };
}

export async function assignParent(formData: FormData) {
  const supabase = await createClient();
  const parentId = String(formData.get("parent_id") ?? "");
  const childId = String(formData.get("child_id") ?? "");
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_admin) return { error: "Not authorized." };

  const { error } = await supabase.from("parent_children").insert({
    parent_id: parentId,
    child_id: childId,
  });

  if (error) return { error: error.message };

  revalidatePath("/family/members");
  return { success: true };
}

export async function removeParent(formData: FormData) {
  const supabase = await createClient();
  const parentId = String(formData.get("parent_id") ?? "");
  const childId = String(formData.get("child_id") ?? "");
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_admin) return { error: "Not authorized." };

  const { error } = await supabase
    .from("parent_children")
    .delete()
    .eq("parent_id", parentId)
    .eq("child_id", childId);

  if (error) return { error: error.message };

  revalidatePath("/family/members");
  return { success: true };
}

export async function removeMember(formData: FormData) {
  const supabase = await createClient();
  const userId = String(formData.get("user_id") ?? "");
  const profile = await getCurrentProfile();
  if (!profile || !profile.is_admin) return { error: "Not authorized." };

  const { data: target } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (!target) return { error: "User not found." };
  if (target.is_admin) return { error: "Cannot remove another admin." };
  if (target.is_creator) return { error: "Cannot remove the family creator." };

  // Delete parent/child assignments for this user
  await supabase.from("parent_children").delete().eq("parent_id", userId);
  await supabase.from("parent_children").delete().eq("child_id", userId);

  // Delete demotion requests
  await supabase.from("demotion_requests").delete().eq("user_id", userId);

  // Delete profile
  const { error } = await supabase.from("profiles").delete().eq("id", userId);

  if (error) return { error: error.message };

  // Note: auth.users record is not deleted — that's a separate concern.
  // The user's auth record remains but they have no profile, so they can't do anything.

  revalidatePath("/family/members");
  return { success: true };
}

export async function getPendingDemotions() {
  const supabase = await createClient();
  const profile = await getCurrentProfile();
  if (!profile) return [];

  // Admins see all pending demotions in family
  if (profile.is_admin) {
    const { data } = await supabase
      .from("demotion_requests")
      .select("*, profiles!demotion_requests_user_id_fkey(*)")
      .eq("status", "pending")
      .in(
        "user_id",
        (
          await supabase
            .from("profiles")
            .select("id")
            .eq("family_id", profile.family_id)
        ).data?.map((p) => p.id) ?? [],
      );
    return data ?? [];
  }

  // Non-admin sees only their own pending demotions
  const { data } = await supabase
    .from("demotion_requests")
    .select("*")
    .eq("user_id", profile.id)
    .eq("status", "pending");

  return data ?? [];
}