import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { getStaffRole } from "@/lib/staff-auth";

export const dynamic = "force-dynamic";

// Route ADMIN : liste et validation des heures déclarées par les salariés.
// (La route salarié, pour déclarer ses heures, est /api/staff/time-entries.)

export async function GET() {
  if (await getStaffRole() !== "admin") return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  const supabase = await createServerClient();
  const { data, error } = await supabase.from("staff_time_entries")
    .select("id, shift_id, employee_id, actual_starts_at, actual_ends_at, status, employee_note, admin_note, submitted_at, validated_at, staff_employees(first_name, last_name, email), staff_shifts(starts_at, ends_at, notes)")
    .order("submitted_at", { ascending: false })
    .limit(300);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  // Supabase peut renvoyer les relations sous forme de tableau : on garde le premier élément.
  const entries = (data ?? []).map((entry: any) => ({
    ...entry,
    staff_employees: Array.isArray(entry.staff_employees) ? entry.staff_employees[0] ?? null : entry.staff_employees,
    staff_shifts: Array.isArray(entry.staff_shifts) ? entry.staff_shifts[0] ?? null : entry.staff_shifts,
  }));
  return NextResponse.json({ entries });
}

export async function PATCH(request: Request) {
  if (await getStaffRole() !== "admin") return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string" || !["approved", "rejected"].includes(body.status)) {
    return NextResponse.json({ error: "Décision invalide." }, { status: 400 });
  }
  const note = typeof body.admin_note === "string" ? body.admin_note.trim() : "";
  if (body.status === "rejected" && !note) {
    return NextResponse.json({ error: "Indique au salarié ce qu'il doit corriger (commentaire obligatoire pour un refus)." }, { status: 400 });
  }
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("staff_time_entries").update({
    status: body.status,
    admin_note: note || null,
    validated_by: user?.id ?? null,
    validated_at: new Date().toISOString(),
  }).eq("id", body.id).eq("status", "pending").select("id").maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data) return NextResponse.json({ error: "Déclaration introuvable ou déjà traitée. Actualise la page." }, { status: 409 });
  return NextResponse.json({ ok: true });
}
