import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase-server";
import { getStaffRole } from "@/lib/staff-auth";
import StaffCalendar from "./StaffCalendar";
import { dropExtrasWithShift } from "@/lib/staff-extras";

export const dynamic = "force-dynamic";

function getWeekStart(value?: string) {
  const date = value ? new Date(`${value}T12:00:00`) : new Date();
  if (Number.isNaN(date.getTime())) return new Date();
  const day = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - day);
  date.setHours(0, 0, 0, 0);
  return date;
}

function toDateInput(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export default async function AdminStaffPlanningPage({
  searchParams,
}: {
  searchParams: Promise<{ semaine?: string }>;
}) {
  const role = await getStaffRole();
  if (role !== "admin") redirect("/login");

  const params = await searchParams;
  const weekStart = getWeekStart(params.semaine);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);

  const supabase = await createServerClient();
  const prevWeekStart = new Date(weekStart);
  prevWeekStart.setDate(prevWeekStart.getDate() - 7);
  const DAY = 24 * 60 * 60 * 1000;

  const [{ data: employees, error: employeesError }, { data: shifts, error: shiftsError }, { data: extras, error: extrasError }, { data: previousShifts }] =
    await Promise.all([
      supabase
        .from("staff_employees")
        .select("id, first_name, last_name, is_active")
        .eq("is_active", true)
        .order("last_name"),
      supabase
        .from("staff_shifts")
        .select("id, employee_id, starts_at, ends_at, status, notes")
        .gte("starts_at", new Date(weekStart.getTime() - 24 * 60 * 60 * 1000).toISOString())
        .lt("starts_at", new Date(weekEnd.getTime() + 24 * 60 * 60 * 1000).toISOString())
        .neq("status", "cancelled")
        .order("starts_at"),
      supabase
        .from("staff_extra_slots")
        .select("id, assigned_employee_id, starts_at, ends_at, status, description")
        .eq("status", "assigned")
        .gte("starts_at", new Date(weekStart.getTime() - 24 * 60 * 60 * 1000).toISOString())
        .lt("starts_at", new Date(weekEnd.getTime() + 24 * 60 * 60 * 1000).toISOString())
        .order("starts_at"),
      // Semaine précédente (marge d'un jour pour les fuseaux), pour « Copier la semaine précédente »
      supabase
        .from("staff_shifts")
        .select("id, employee_id, starts_at, ends_at, status, notes")
        .gte("starts_at", new Date(prevWeekStart.getTime() - DAY).toISOString())
        .lt("starts_at", new Date(weekStart.getTime() + DAY).toISOString())
        .neq("status", "cancelled")
        .order("starts_at"),
    ]);

  const legacyExtras = await dropExtrasWithShift(supabase, extras ?? [], (extra) => extra.assigned_employee_id);

  return (
    <main className="min-h-screen bg-[#f8f7f3] px-3 py-8 sm:px-6">
      <div className="mx-auto max-w-[1500px]">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-800">Administration · Équipe</p>
          <h1 className="mt-2 text-3xl font-semibold text-stone-900">Planning du personnel</h1>
          <p className="mt-1 text-sm text-stone-500">Organisation hebdomadaire des horaires.</p>
        </div>
        {(employeesError || shiftsError || extrasError) && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            Impossible de charger le planning : {employeesError?.message || shiftsError?.message || extrasError?.message}
          </div>
        )}
        <StaffCalendar
          initialWeek={toDateInput(weekStart)}
          employees={employees ?? []}
          shifts={shifts ?? []}
          previousShifts={previousShifts ?? []}
          extras={legacyExtras.filter((extra) => extra.assigned_employee_id).map((extra) => ({ ...extra, employee_id: extra.assigned_employee_id as string }))}
        />
      </div>
    </main>
  );
}
