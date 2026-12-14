import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase-server";
import { getStaffRole } from "@/lib/staff-auth";
import EmployeePortal from "./EmployeePortal";
import StaffLogoutButton from "@/components/StaffLogoutButton";

export const dynamic = "force-dynamic";

export default async function PlanningEquipePage() {
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const role = await getStaffRole();
  if (role === "admin") redirect("/admin/planning");
  if (role !== "employee") redirect("/login?error=profil");

  const { data: employee } = await supabase.from("staff_employees")
    .select("first_name, is_active").eq("user_id", user.id).maybeSingle();
  if (!employee?.is_active) {
    await supabase.auth.signOut();
    redirect("/login?error=inactive");
  }

  return (
    <main className="min-h-screen bg-[#f8f7f3] px-4 py-8 sm:px-6 sm:py-12">
      <StaffLogoutButton />
      <div className="mx-auto max-w-6xl">
        <p className="text-sm uppercase tracking-widest text-stone-500">Espace équipe</p>
        <h1 className="mt-2 text-3xl font-semibold text-stone-900">Bonjour {employee.first_name}</h1>
        <p className="mt-2 text-stone-600">Retrouve ton planning hebdomadaire ci-dessous, corrige les heures travaillées et manifeste ton intérêt pour les services supplémentaires qui sont proposés.</p>
        <EmployeePortal />
      </div>
    </main>
  );
}
