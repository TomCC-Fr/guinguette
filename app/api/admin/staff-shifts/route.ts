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
  const { data: { user } } = await supabase.auth.getUser();

  // Création groupée (ex. copie de la semaine précédente)
  if (body && Array.isArray(body.shifts)) {
    if (body.shifts.length === 0 || body.shifts.length > 300 || !body.shifts.every((item: unknown) => item && typeof item === "object" && validPayload(item as Record<string, unknown>))) {
      return NextResponse.json({ error: "Données invalides. Les horaires doivent être au quart d'heure." }, { status: 400 });
    }
    const rows = body.shifts.map((item: Record<string, unknown>) => ({
      employee_id: item.employee_id, starts_at: item.starts_at, ends_at: item.ends_at,
      status: item.status, notes: item.notes, created_by: user?.id ?? null,
    }));
    const { data, error } = await supabase.from("staff_shifts").insert(rows).select("id");
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ created: data?.length ?? 0 }, { status: 201 });
  }

  if (!body || !validPayload(body)) return NextResponse.json({ error: "Données invalides. Les horaires doivent être au quart d'heure." }, { status: 400 });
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

  // Publication groupée des brouillons (ex. « Publier la semaine »)
  if (body && body.action === "publish") {
    const ids = body.ids;
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 500 || !ids.every((id: unknown) => typeof id === "string")) {
      return NextResponse.json({ error: "Aucun horaire à publier." }, { status: 400 });
    }
    const { data, error } = await supabase.from("staff_shifts")
      .update({ status: "published", updated_at: new Date().toISOString() })
      .in("id", ids).eq("status", "draft").select("id");
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ published: data?.length ?? 0 });
  }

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
