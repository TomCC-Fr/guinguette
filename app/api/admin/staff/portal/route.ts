import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { getStaffRole } from "@/lib/staff-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  if (await getStaffRole() !== "employee") {
    return NextResponse.json({ error: "Accès réservé aux salariés." }, { status: 403 });
  }

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Session expirée." }, { status: 401 });

  const { data: employee } = await supabase
    .from("staff_employees")
    .select("id, is_active")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!employee?.is_active) return NextResponse.json({ error: "Compte salarié inactif." }, { status: 403 });

  const [shifts, slots, requests] = await Promise.all([
    supabase.from("staff_shifts").select("id, starts_at, ends_at, status, notes")
      .eq("employee_id", employee.id).eq("status", "published").order("starts_at"),
    supabase.from("staff_extra_slots").select("id, starts_at, ends_at, description")
      .eq("status", "open").gte("ends_at", new Date().toISOString()).order("starts_at"),
    supabase.from("staff_extra_requests").select("id, slot_id, status, requested_at, admin_note")
      .eq("employee_id", employee.id).order("requested_at", { ascending: false }),
  ]);

  const error = shifts.error || slots.error || requests.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ shifts: shifts.data ?? [], slots: slots.data ?? [], requests: requests.data ?? [] });
}

export async function POST(request: Request) {
  if (await getStaffRole() !== "employee") {
    return NextResponse.json({ error: "Accès réservé aux salariés." }, { status: 403 });
  }
  const body = await request.json().catch(() => null);
  if (!body || typeof body.slot_id !== "string") {
    return NextResponse.json({ error: "Créneau invalide." }, { status: 400 });
  }

  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Session expirée." }, { status: 401 });
  const { data: employee } = await supabase.from("staff_employees")
    .select("id, is_active").eq("user_id", user.id).maybeSingle();
  if (!employee?.is_active) return NextResponse.json({ error: "Compte salarié inactif." }, { status: 403 });

  // Le créneau doit toujours être ouvert au moment de la demande.
  const { data: slot } = await supabase.from("staff_extra_slots")
    .select("id, starts_at, ends_at, status").eq("id", body.slot_id).eq("status", "open").maybeSingle();
  if (!slot || new Date(slot.starts_at).getTime() <= Date.now()) {
    return NextResponse.json({ error: "Ce créneau n'est plus disponible." }, { status: 409 });
  }

  const { error } = await supabase.from("staff_extra_requests").insert({
    slot_id: slot.id,
    employee_id: employee.id,
    status: "pending",
  });
  if (error) {
    if (error.code === "23505") return NextResponse.json({ error: "Tu as déjà demandé ce créneau." }, { status: 409 });
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
