import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase-server";
import { getStaffRole } from "@/lib/staff-auth";
import { Resend } from "resend";
import { dropExtrasWithShift, extraShiftNote } from "@/lib/staff-extras";

export const dynamic = "force-dynamic";
const resend = new Resend(process.env.RESEND_API_KEY);
const MAIL_FROM = "La Guinguette du Père Chapuis <reservation@guinguetteduperechapuis.fr>";
const fmtMail = (value: string) => new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
async function sendMail(to: string, subject: string, html: string) {
  if (!process.env.RESEND_API_KEY) return false;
  try { const result = await resend.emails.send({ from: MAIL_FROM, to, subject, html }); return !result.error; } catch { return false; }
}
const quarterHour = (value: string) => {
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getSeconds() === 0 && date.getMinutes() % 15 === 0;
};

// Les semaines sont calculées selon le fuseau de la guinguette (Europe/Paris).
function parisParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(date);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function parisMidnightUtc(year: number, month: number, day: number) {
  const guess = Date.UTC(year, month - 1, day, 0, 0, 0);
  const local = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(guess));
  const values = Object.fromEntries(local.map((part) => [part.type, part.value]));
  const representedAsUtc = Date.UTC(+values.year, +values.month - 1, +values.day, +values.hour, +values.minute, +values.second);
  return new Date(guess - (representedAsUtc - guess));
}

function parisWeekBounds(value: string) {
  const date = new Date(value);
  const parts = parisParts(date);
  const day = new Date(`${parts.year}-${parts.month}-${parts.day}T12:00:00Z`).getUTCDay();
  const daysSinceMonday = (day + 6) % 7;
  const monday = new Date(Date.UTC(+parts.year, +parts.month - 1, +parts.day - daysSinceMonday));
  const nextMonday = new Date(monday);
  nextMonday.setUTCDate(nextMonday.getUTCDate() + 7);
  return {
    start: parisMidnightUtc(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate()),
    end: parisMidnightUtc(nextMonday.getUTCFullYear(), nextMonday.getUTCMonth() + 1, nextMonday.getUTCDate()),
  };
}

function overlaps(start: string, end: string, rangeStart: Date, rangeEnd: Date) {
  return new Date(start).getTime() < rangeEnd.getTime() && new Date(end).getTime() > rangeStart.getTime();
}

function hoursWithinWeek(items: { starts_at: string; ends_at: string }[], start: Date, end: Date) {
  const milliseconds = items.reduce((total, item) => {
    const from = Math.max(new Date(item.starts_at).getTime(), start.getTime());
    const to = Math.min(new Date(item.ends_at).getTime(), end.getTime());
    return total + Math.max(0, to - from);
  }, 0);
  return Math.round((milliseconds / 3_600_000) * 100) / 100;
}

function formatShort(value: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris", weekday: "short", day: "numeric", month: "short",
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(value));
}

export async function GET() {
  if (await getStaffRole() !== "admin") return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  const supabase = await createServerClient();
  const { data, error } = await supabase.from("staff_extra_slots")
    .select("id, starts_at, ends_at, status, department, description, assigned_employee_id, staff_extra_requests(id, status, employee_id, staff_employees(first_name, last_name))")
    .order("starts_at", { ascending: false }).limit(100);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  // Enrichit chaque demande en attente avec la charge hebdomadaire et les services voisins.
  const slots = await Promise.all((data ?? []).map(async (slot: any) => {
    const requests = await Promise.all((slot.staff_extra_requests ?? []).map(async (request: any) => {
      if (request.status !== "pending") return request;
      const bounds = parisWeekBounds(slot.starts_at);
      const from = new Date(bounds.start.getTime() - 14 * 86_400_000).toISOString();
      const to = new Date(bounds.end.getTime() + 14 * 86_400_000).toISOString();
      const [shiftResult, assignedResult] = await Promise.all([
        supabase.from("staff_shifts").select("id, starts_at, ends_at")
          .eq("employee_id", request.employee_id).eq("status", "published")
          .gte("starts_at", from).lt("starts_at", to),
        supabase.from("staff_extra_slots").select("id, starts_at, ends_at")
          .eq("assigned_employee_id", request.employee_id).eq("status", "assigned")
          .gte("starts_at", from).lt("starts_at", to),
      ]);
      if (shiftResult.error) throw new Error(shiftResult.error.message);
      if (assignedResult.error) throw new Error(assignedResult.error.message);
      const legacyExtras = await dropExtrasWithShift(supabase, assignedResult.data ?? [], () => request.employee_id);
      const planned = [...(shiftResult.data ?? []), ...legacyExtras]
        .filter((item) => item.id !== slot.id && overlaps(item.starts_at, item.ends_at, new Date(from), new Date(to)))
        .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
      const previous = planned.filter((item) => new Date(item.ends_at).getTime() <= new Date(slot.starts_at).getTime()).at(-1) ?? null;
      const next = planned.find((item) => new Date(item.starts_at).getTime() >= new Date(slot.ends_at).getTime()) ?? null;
      return {
        ...request,
        context: {
          weekly_hours: hoursWithinWeek(planned, bounds.start, bounds.end),
          week_start: bounds.start.toISOString(),
          week_end: bounds.end.toISOString(),
          previous: previous ? { starts_at: previous.starts_at, ends_at: previous.ends_at } : null,
          next: next ? { starts_at: next.starts_at, ends_at: next.ends_at } : null,
        },
      };
    }));
    return { ...slot, staff_extra_requests: requests };
  }));
  return NextResponse.json({ slots });
}
export async function POST(request: Request) {
  if (await getStaffRole() !== "admin") return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.starts_at !== "string" || typeof body.ends_at !== "string" ||
      !quarterHour(body.starts_at) || !quarterHour(body.ends_at) ||
      new Date(body.ends_at).getTime() <= new Date(body.starts_at).getTime() ||
      (body.description !== null && typeof body.description !== "string") || !["cuisine", "salle"].includes(body.department)) {
    return NextResponse.json({ error: "Horaires invalides : utilise des quarts d'heure et une fin après le début." }, { status: 400 });
  }
  const supabase = await createServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data, error } = await supabase.from("staff_extra_slots").insert({
    starts_at: body.starts_at, ends_at: body.ends_at, description: body.description, department: body.department,
    created_by: user?.id ?? null, status: "open",
  }).select("id").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  // Préviens uniquement les salariés actifs du service concerné.
  const { data: recipients } = await supabase.from("staff_employees")
    .select("email, first_name").eq("is_active", true).eq("department", body.department).not("email", "is", null);
  const subject = `Nouveau créneau supplémentaire – ${body.department === "cuisine" ? "Cuisine" : "Salle"}`;
  const html = `<p>Bonjour,</p><p>Un créneau supplémentaire est proposé pour votre service :</p><p><strong>${fmtMail(body.starts_at)} – ${new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).format(new Date(body.ends_at))}</strong></p>${body.description ? `<p>${body.description}</p>` : ""}<p>Connectez-vous à votre espace salarié pour demander ce créneau.</p>`;
  const emailResults = await Promise.all((recipients ?? []).filter((r: any) => r.email).map((r: any) => sendMail(r.email, subject, html)));
  return NextResponse.json({ id: data.id, notified: emailResults.filter(Boolean).length, notification_warning: emailResults.some((ok) => !ok) ? "Créneau publié, mais certains e-mails n'ont pas pu être envoyés." : null }, { status: 201 });
}

export async function PATCH(request: Request) {
  if (await getStaffRole() !== "admin") return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Modification invalide." }, { status: 400 });
  const supabase = await createServerClient();

  // Validation d'une demande : le créneau n'est attribué qu'après accord admin.
  if (typeof body.request_id === "string" && ["approved", "rejected"].includes(body.status)) {
    const { data: staffRequest, error: requestError } = await supabase.from("staff_extra_requests")
      .select("id, slot_id, employee_id, status").eq("id", body.request_id).single();
    if (requestError || !staffRequest) return NextResponse.json({ error: "Demande introuvable." }, { status: 404 });
    if (staffRequest.status !== "pending") return NextResponse.json({ error: "Cette demande a déjà été traitée." }, { status: 409 });

    const { data: slot } = await supabase.from("staff_extra_slots").select("id, status")
      .eq("id", staffRequest.slot_id).single();
    if (!slot || (body.status === "approved" && slot.status !== "open")) {
      return NextResponse.json({ error: "Ce créneau n'est plus disponible." }, { status: 409 });
    }
    const { data: { user } } = await supabase.auth.getUser();
    // Vérifie qu'une ligne a réellement été modifiée (RLS peut sinon masquer la mise à jour).
    const { data: updatedRequest, error } = await supabase.from("staff_extra_requests").update({
      status: body.status, reviewed_by: user?.id ?? null, reviewed_at: new Date().toISOString(),
    }).eq("id", staffRequest.id).eq("status", "pending").select("id").maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    if (!updatedRequest) return NextResponse.json({ error: "La demande n'a pas été mise à jour. Vérifie les droits RLS de staff_extra_requests." }, { status: 409 });

    if (body.status === "approved") {
      const { data: assignedSlot, error: slotError } = await supabase.from("staff_extra_slots").update({
        status: "assigned", assigned_employee_id: staffRequest.employee_id, updated_at: new Date().toISOString(),
      }).eq("id", staffRequest.slot_id).eq("status", "open").select("id").maybeSingle();
      if (slotError || !assignedSlot) {
        await supabase.from("staff_extra_requests").update({ status: "pending", reviewed_by: null, reviewed_at: null }).eq("id", staffRequest.id);
        return NextResponse.json({ error: slotError?.message || "Le créneau a déjà été attribué à un autre salarié." }, { status: 409 });
      }
      // L'extra devient un horaire publié : il apparaît au planning et ses heures pourront être déclarées.
      const { data: fullSlot } = await supabase.from("staff_extra_slots").select("starts_at, ends_at, description").eq("id", staffRequest.slot_id).single();
      if (fullSlot) {
        const { error: shiftError } = await supabase.from("staff_shifts").insert({
          employee_id: staffRequest.employee_id, starts_at: fullSlot.starts_at, ends_at: fullSlot.ends_at,
          status: "published", notes: extraShiftNote(fullSlot.description), created_by: user?.id ?? null,
        });
        if (shiftError) console.error("Création de l'horaire extra impossible :", shiftError.message);
      }
    }
    if (body.status === "approved") {
      // Une fois le créneau attribué, les autres demandes en attente sont refusées.
      const { data: otherRequests } = await supabase.from("staff_extra_requests")
        .select("id, employee_id, staff_employees(email, first_name)")
        .eq("slot_id", staffRequest.slot_id).eq("status", "pending").neq("id", staffRequest.id);
      const { error: rejectError } = await supabase.from("staff_extra_requests").update({
        status: "rejected", reviewed_by: user?.id ?? null, reviewed_at: new Date().toISOString(),
        admin_note: "Un autre salarié a été retenu pour ce créneau.",
      }).eq("slot_id", staffRequest.slot_id).eq("status", "pending").neq("id", staffRequest.id);
      if (rejectError) return NextResponse.json({ error: rejectError.message }, { status: 400 });
      const { data: rejectedSlot } = await supabase.from("staff_extra_slots").select("starts_at, department").eq("id", staffRequest.slot_id).single();
      await Promise.all((otherRequests ?? []).map(async (item: any) => {
        const recipient = Array.isArray(item.staff_employees) ? item.staff_employees[0] : item.staff_employees;
        if (recipient?.email && rejectedSlot) await sendMail(recipient.email, "Votre demande de créneau a été refusée", `<p>Bonjour ${recipient.first_name},</p><p>Le créneau du <strong>${fmtMail(rejectedSlot.starts_at)}</strong> (${rejectedSlot.department === "cuisine" ? "Cuisine" : "Salle"}) a été attribué à un autre salarié.</p>`);
      }));
    }
    const [{ data: employee }, { data: slotDetails }] = await Promise.all([
      supabase.from("staff_employees").select("email, first_name").eq("id", staffRequest.employee_id).single(),
      supabase.from("staff_extra_slots").select("starts_at, ends_at, department, description").eq("id", staffRequest.slot_id).single(),
    ]);
    const accepted = body.status === "approved";
    const statusText = accepted ? "accepté" : "refusé";
    let notificationSent = false;
    if (employee?.email && slotDetails) notificationSent = await sendMail(
      employee.email,
      `Votre demande de créneau a été ${statusText}`,
      `<p>Bonjour ${employee.first_name},</p><p>Votre demande pour le créneau du <strong>${fmtMail(slotDetails.starts_at)}</strong> (${slotDetails.department === "cuisine" ? "Cuisine" : "Salle"}) a été <strong>${statusText}</strong>.</p>${accepted ? "<p>Le créneau est ajouté à votre planning.</p>" : "<p>Le créneau ne vous a pas été attribué.</p>"}`
    );
    return NextResponse.json({ ok: true, notification_sent: notificationSent, notification_warning: employee?.email && !notificationSent ? "Décision enregistrée, mais l'e-mail n'a pas pu être envoyé." : null });
  }

  if (typeof body.id === "string" && ["cuisine", "salle"].includes(body.department)) {
    const { error } = await supabase.from("staff_extra_slots").update({ department: body.department, updated_at: new Date().toISOString() }).eq("id", body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  }
  if (typeof body.id !== "string" || !["cancelled", "open"].includes(body.status)) {
    return NextResponse.json({ error: "Modification invalide." }, { status: 400 });
  }
  const { error } = await supabase.from("staff_extra_slots").update({ status: body.status, updated_at: new Date().toISOString() }).eq("id", body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}
