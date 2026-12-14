import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { getStaffRole } from "@/lib/staff-auth";

function isQuarterHour(value: string) {
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getSeconds() === 0 && date.getMilliseconds() === 0 && date.getMinutes() % 15 === 0;
}

function validPayload(body: Record<string, unknown>) {
  return typeof body.employee_id === "string" &&
    typeof body.starts_at === "string" && isQuarterHour(body.starts_at) &&
    typeof body.ends_at === "string" && isQuarterHour(body.ends_at) &&
    new Date(body.ends_at).getTime() > new Date(body.starts_at).getTime() &&
    (body.status === "draft" || body.status === "published") &&
    (body.notes === null || typeof body.notes === "string");
}

async function requireAdmin() {
  if (await getStaffRole() !== "admin") return null;
  return createServerClient();
}

export async function POST(request: Request) {
  const supabase = await requireAdmin();
  if (!supabase) return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body || !validPayload(body)) return NextResponse.json({ error: "Données invalides. Les horaires doivent être au quart d'heure." }, { status: 400 });
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("staff_shifts").insert({
    employee_id: body.employee_id,
    starts_at: body.starts_at,
    ends_at: body.ends_at,
    status: body.status,
    notes: body.notes,
    created_by: user?.id ?? null,
  }).select("id").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ id: data.id }, { status: 201 });
}

export async function PATCH(request: Request) {
  const supabase = await requireAdmin();
  if (!supabase) return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string" || !validPayload(body)) return NextResponse.json({ error: "Données invalides." }, { status: 400 });
  const { error } = await supabase.from("staff_shifts").update({
    employee_id: body.employee_id,
    starts_at: body.starts_at,
    ends_at: body.ends_at,
    status: body.status,
    notes: body.notes,
    updated_at: new Date().toISOString(),
  }).eq("id", body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: Request) {
  const supabase = await requireAdmin();
  if (!supabase) return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string") return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 });
  // Suppression logique : conserve l'historique si une déclaration d'heures existe.
  const { error } = await supabase.from("staff_shifts").update({ status: "cancelled", updated_at: new Date().toISOString() }).eq("id", body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
