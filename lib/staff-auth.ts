import { createServerClient } from "@/lib/supabase-server";

export type StaffRole = "admin" | "employee";

// Lit le rôle associé au compte Supabase actuellement connecté.
export async function getStaffRole(): Promise<StaffRole | null> {
  const supabase = await createServerClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const { data: profile, error } = await supabase
    .from("user_profiles")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !profile) return null;
  return profile.role === "admin" || profile.role === "employee"
    ? profile.role
    : null;
}
