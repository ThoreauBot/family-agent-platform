import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/dashboard";

  if (code) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value),
            );
          },
        },
      },
    );

    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.user) {
      const user = data.user;
      const metadata = user.user_metadata;

      // Check if profile already exists (e.g., re-verification)
      const { data: existingProfile } = await supabase
        .from("profiles")
        .select("id")
        .eq("id", user.id)
        .single();

      if (!existingProfile) {
        const displayName = (metadata.display_name as string) ?? "User";
        const inviteCode = metadata.invite_code as string | null;

        if (inviteCode) {
          // Join existing family with invite code → created as managed
          const { data: family } = await supabase
            .from("families")
            .select("id, name")
            .eq("invite_code", inviteCode)
            .single();

          if (family) {
            // Create managed profile
            const { error: profileError } = await supabase
              .from("profiles")
              .insert({
                id: user.id,
                family_id: family.id,
                display_name: displayName,
                tier: "managed",
                is_admin: false,
                is_creator: false,
              });

            if (profileError) {
              console.error("Failed to create profile:", profileError);
            }
          }
        } else {
          // No invite code → create new family as admin
          const { data: family, error: familyError } = await supabase
            .from("families")
            .insert({
              name: `${displayName}'s Family`,
            })
            .select("id")
            .single();

          if (!familyError && family) {
            // Create admin + creator profile
            const { error: profileError } = await supabase
              .from("profiles")
              .insert({
                id: user.id,
                family_id: family.id,
                display_name: displayName,
                tier: "manager",
                is_admin: true,
                is_creator: true,
              });

            if (profileError) {
              console.error("Failed to create profile:", profileError);
            }
          } else {
            console.error("Failed to create family:", familyError);
          }
        }
      }
    }
  }

  // URL to redirect to after sign in process completes
  return NextResponse.redirect(`${origin}${next}`);
}