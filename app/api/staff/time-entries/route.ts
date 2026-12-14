import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { getStaffRole } from "@/lib/staff-auth";

export const dynamic = "force-dynamic";

function validDate(value: unknown): value is string {
  return typeof value === "string" && !Number.isNaN(new Date(value).getTime());
}

// Refuse côté serveur toute heure qui ne respecte pas le pas de 15 minutes.
function isQuarterHour(value: string) {
  const date = new Date(value);
  return date.getMinutes() % 15 === 0 && date.getUTCSeconds() === 0 && date.getUTCMilliseconds() === 0;
}

export async function GET() {
  if (await getStaffRole() !== "employee") return NextResponse.json({ error: "Accès réservé aux salariés." }, { status: 403 });
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Session expirée." }, { status: 401 });
  const { data: employee } = await supabase.from("staff_employees").select("id, is_active").eq("user_id", user.id).maybeSingle();
  if (!employee?.is_active) return NextResponse.json({ error: "Compte salarié inactif." }, { status: 403 });
  const { data, error } = await supabase.from("staff_time_entries")
    .select("id, shift_id, actual_starts_at, actual_ends_at, status, employee_note, admin_note, submitted_at, validated_at")
    .eq("employee_id", employee.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ entries: data ?? [] });
}

export async function POST(request: Request) {
  if (await getStaffRole() !== "employee") return NextResponse.json({ error: "Accès réservé aux salariés." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.shift_id !== "string" || !validDate(body.actual_starts_at) || !validDate(body.actual_ends_at) ||
      new Date(body.actual_ends_at).getTime() <= new Date(body.actual_starts_at).getTime() ||
      !isQuarterHour(body.actual_starts_at) || !isQuarterHour(body.actual_ends_at) ||
      (body.employee_note !== undefined && body.employee_note !== null && typeof body.employee_note !== "string")) {
    return NextResponse.json({ error: "Horaires invalides : début et fin doivent respecter des tranches de 15 minutes (00, 15, 30 ou 45)." }, { status: 400 });
  }
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Session expirée." }, { status: 401 });
  const { data: employee } = await supabase.from("staff_employees").select("id, is_active").eq("user_id", user.id).maybeSingle();
  if (!employee?.is_active) return NextResponse.json({ error: "Compte salarié inactif." }, { status: 403 });
  const { data: shift } = await supabase.from("staff_shifts").select("id, starts_at, ends_at, status, employee_id").eq("id", body.shift_id).eq("employee_id", employee.id).maybeSingle();
  if (!shift || shift.status !== "published") return NextResponse.json({ error: "Service introuvable ou non publié." }, { status: 404 });
  if (new Date(shift.ends_at).getTime() > Date.now()) return NextResponse.json({ error: "Tu pourras déclarer tes heures après la fin du service prévu." }, { status: 409 });
  const now = new Date().toISOString();
  const { data: existing, error: lookupError } = await supabase.from("staff_time_entries").select("id, status").eq("shift_id", shift.id).maybeSingle();
  if (lookupError) return NextResponse.json({ error: lookupError.message }, { status: 400 });
  if (existing?.status === "approved") return NextResponse.json({ error: "Cette déclaration a déjà été validée. Contacte un administrateur pour la corriger." }, { status: 409 });
  const values = { employee_id: employee.id, shift_id: shift.id, actual_starts_at: body.actual_starts_at, actual_ends_at: body.actual_ends_at, employee_note: typeof body.employee_note === "string" ? body.employee_note.trim() : null, status: "pending", submitted_at: now, admin_note: null, validated_by: null, validated_at: null };
  const result = existing
    ? await supabase.from("staff_time_entries").update(values).eq("id", existing.id).select("id").single()
    : await supabase.from("staff_time_entries").insert(values).select("id").single();
  if (result.error) return NextResponse.json({ error: result.error.message }, { status: 400 });
  return NextResponse.json({ ok: true, id: result.data.id }, { status: 201 });
}
