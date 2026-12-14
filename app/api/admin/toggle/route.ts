import { getStaffRole } from "@/lib/staff-auth";
import { createServerClient } from "@/lib/supabase-server";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  if ((await getStaffRole()) !== "admin") {
    return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  }
  const supabase = await createServerClient();
  const { id, processed } = await req.json();

  await supabase
    .from("reservations")
    .update({ processed })
    .eq("id", id);

  const { error } = await supabase
    .from("reservations")
    .update({ processed })
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}