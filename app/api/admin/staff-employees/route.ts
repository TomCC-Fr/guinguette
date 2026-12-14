import { NextResponse } from "next/server";
import { getStaffRole } from "@/lib/staff-auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const runtime = "nodejs";

async function requireAdmin() {
  return (await getStaffRole()) === "admin";
}

export async function GET() {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  }

  const { data, error } = await supabaseAdmin
    .from("staff_employees")
    .select("id, user_id, first_name, last_name, email, is_active, department, created_at")
    .order("last_name", { ascending: true });

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ employees: data ?? [] });
}

export async function POST(request: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const firstName = typeof body?.first_name === "string" ? body.first_name.trim() : "";
  const lastName = typeof body?.last_name === "string" ? body.last_name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const department = body?.department === "cuisine" ? "cuisine" : body?.department === "salle" ? "salle" : null;

  if (!firstName || !lastName || !/^\S+@\S+\.\S+$/.test(email) || !department) {
    return NextResponse.json({ error: "Prénom, nom et adresse e-mail valides obligatoires." }, { status: 400 });
  }

  // Le lien d'invitation revient sur le site pour permettre au salarié de définir son mot de passe.
  const origin = new URL(request.url).origin;
  const redirectTo = `${origin}/auth/callback?next=/auth/activation`;
  const { data: invitation, error: invitationError } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, { redirectTo });

  if (invitationError || !invitation.user) {
    return NextResponse.json({ error: invitationError?.message ?? "Invitation impossible." }, { status: 400 });
  }

  const userId = invitation.user.id;
  const { error: profileError } = await supabaseAdmin
    .from("user_profiles")
    .upsert({ user_id: userId, role: "employee" }, { onConflict: "user_id" });

  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(userId);
    return NextResponse.json({ error: `Profil non créé : ${profileError.message}` }, { status: 400 });
  }

  const { data: employee, error: employeeError } = await supabaseAdmin
    .from("staff_employees")
    .insert({ user_id: userId, first_name: firstName, last_name: lastName, email, department, is_active: true })
    .select("id, user_id, first_name, last_name, email, is_active, department, created_at")
    .single();

  if (employeeError) {
    await supabaseAdmin.from("user_profiles").delete().eq("user_id", userId);
    await supabaseAdmin.auth.admin.deleteUser(userId);
    return NextResponse.json({ error: `Fiche salarié non créée : ${employeeError.message}` }, { status: 400 });
  }

  return NextResponse.json({ employee, message: "Invitation envoyée." }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (!(await requireAdmin())) {
    return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  if (!body || typeof body.id !== "string" || (typeof body.is_active !== "boolean" && !["cuisine", "salle"].includes(body.department))) {
    return NextResponse.json({ error: "Données invalides." }, { status: 400 });
  }

  const updates: { is_active?: boolean; department?: "cuisine" | "salle"; first_name?: string; last_name?: string; updated_at: string } = {
    updated_at: new Date().toISOString(),
  };
  if (typeof body.is_active === "boolean") updates.is_active = body.is_active;
  if (body.department === "cuisine" || body.department === "salle") updates.department = body.department;
  if (typeof body.first_name === "string" && body.first_name.trim()) updates.first_name = body.first_name.trim();
  if (typeof body.last_name === "string" && body.last_name.trim()) updates.last_name = body.last_name.trim();

  const { data, error } = await supabaseAdmin
    .from("staff_employees")
    .update(updates)
    .eq("id", body.id)
    .select("id, user_id, first_name, last_name, email, is_active, department, created_at")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ employee: data });
}
