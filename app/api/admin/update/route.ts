import { getStaffRole } from "@/lib/staff-auth";
import { createServerClient } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  if ((await getStaffRole()) !== "admin") {
    return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  }
  const supabase = await createServerClient();
  const body = await req.json().catch(() => null);
  if (!body || typeof body.id !== "string") {
    return NextResponse.json({ error: "Identifiant invalide." }, { status: 400 });
  }
  const { id } = body;

  // Seuls ces champs peuvent être modifiés depuis l'admin
  const fields: Record<string, unknown> = {};
  if (typeof body.nom === "string" && body.nom.trim()) fields.nom = body.nom.trim();
  if (typeof body.heure === "string" && /^\d{2}:\d{2}/.test(body.heure)) fields.heure = body.heure.slice(0, 5);
  if (Number.isInteger(Number(body.personnes)) && Number(body.personnes) > 0) fields.personnes = Number(body.personnes);
  if (typeof body.telephone === "string") fields.telephone = body.telephone.trim() || null;
  if (typeof body.email === "string") fields.email = body.email.trim() || null;
  if (typeof body.commentaire === "string") fields.commentaire = body.commentaire.trim() || null;
  if (Object.keys(fields).length === 0) {
    return NextResponse.json({ error: "Aucune modification valide." }, { status: 400 });
  }

  const { error } = await supabase
    .from("reservations")
    .update(fields)
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
