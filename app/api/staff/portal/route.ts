import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { getStaffRole } from "@/lib/staff-auth";
import { dropExtrasWithShift } from "@/lib/staff-extras";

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

  const [shiftsResult, slotsResult, requestsResult, assignedResult] = await Promise.all([
    supabase.from("staff_shifts").select("id, starts_at, ends_at, status, notes")
      .eq("employee_id", employee.id).eq("status", "published").order("starts_at"),
    supabase.from("staff_extra_slots").select("id, starts_at, ends_at, description, department")
      .eq("status", "open").gte("ends_at", new Date().toISOString()).order("starts_at"),
    supabase.from("staff_extra_requests").select("id, slot_id, status, requested_at, admin_note")
      .eq("employee_id", employee.id).order("requested_at", { ascending: false }),
    supabase.from("staff_extra_slots").select("id, starts_at, ends_at, description, department, status")
      .eq("assigned_employee_id", employee.id).eq("status", "assigned").order("starts_at"),
  ]);

  const error = shiftsResult.error || slotsResult.error || requestsResult.error || assignedResult.error;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Récupère les dates des demandes, y compris celles déjà acceptées ou refusées.
  const requestRows = requestsResult.data ?? [];
  const requestSlotIds = [...new Set(requestRows.map((item) => item.slot_id))];
  const { data: requestSlots, error: requestSlotsError } = requestSlotIds.length
    ? await supabase.from("staff_extra_slots").select("id, starts_at, ends_at, description, department, status").in("id", requestSlotIds)
    : { data: [], error: null };
  if (requestSlotsError) return NextResponse.json({ error: requestSlotsError.message }, { status: 400 });
  const slotById = new Map((requestSlots ?? []).map((slot) => [slot.id, slot]));
  const requests = requestRows.map((item) => ({ ...item, slot: slotById.get(item.slot_id) ?? null }));

  // Les demandes en attente et les extras attribués deviennent des événements du calendrier.
  const calendarExtras = [
    ...requestRows.filter((item) => item.status === "pending").map((item) => ({
      ...slotById.get(item.slot_id), id: `extra-${item.slot_id}`, kind: "extra", extra_status: "pending",
      notes: slotById.get(item.slot_id)?.description ?? null,
    })),
    ...(await dropExtrasWithShift(supabase, assignedResult.data ?? [], () => employee.id)).map((slot) => ({
      ...slot, id: `extra-${slot.id}`, kind: "extra", extra_status: "approved", notes: slot.description,
    })),
  ].filter((slot: any) => slot.starts_at && slot.ends_at);

  return NextResponse.json({
    shifts: [...(shiftsResult.data ?? []), ...calendarExtras].sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
    slots: slotsResult.data ?? [],
    requests,
  });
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
