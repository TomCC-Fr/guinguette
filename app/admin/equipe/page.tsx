import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase-server";
import { getStaffRole } from "@/lib/staff-auth";
import EmployeeManager from "./EmployeeManager";

export const dynamic = "force-dynamic";

type Employee = {
  id: string;
  user_id: string | null;
  first_name: string;
  last_name: string;
  email: string | null;
  is_active: boolean;
  department: "cuisine" | "salle";
  created_at: string;
};

export default async function AdminEmployeesPage() {
  if ((await getStaffRole()) !== "admin") redirect("/login");
  const supabase = await createServerClient();
  const { data, error } = await supabase
    .from("staff_employees")
    .select("id, user_id, first_name, last_name, email, is_active, department, created_at")
    .order("last_name", { ascending: true });

  return (
    <main className="min-h-screen bg-[#f8f7f3] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-800">Administration · Équipe</p>
          <h1 className="mt-2 text-3xl font-semibold text-stone-900">Gestion des salariés</h1>
          <p className="mt-1 text-sm text-stone-500">Crée les fiches et envoie les invitations de connexion individuelles.</p>
        </div>
        {error ? (
          <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">Chargement impossible : {error.message}</p>
        ) : (
          <EmployeeManager initialEmployees={(data ?? []) as Employee[]} />
        )}
      </div>
    </main>
  );
}
