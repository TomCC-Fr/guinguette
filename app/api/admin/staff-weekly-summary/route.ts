import { NextResponse } from "next/server";
import { Resend } from "resend";
import { createServerClient } from "@/lib/supabase-server";
import { getStaffRole } from "@/lib/staff-auth";
import { dropExtrasWithShift } from "@/lib/staff-extras";
import { createStaffWeeklyCalendarPdf } from "@/lib/staff-weekly-pdf";

export const runtime = "nodejs";
const resend = new Resend(process.env.RESEND_API_KEY);
const FROM = "La Guinguette du Père Chapuis <reservation@guinguetteduperechapuis.fr>";

function parisMidnight(date: string) {
  // Convertit minuit à Paris en instant UTC, y compris lors des changements d'heure.
  const [year, month, day] = date.split("-").map(Number);
  const guess = new Date(Date.UTC(year, month - 1, day));
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(guess);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return new Date(guess.getTime() - (Date.UTC(+values.year, +values.month - 1, +values.day, +values.hour, +values.minute, +values.second) - guess.getTime()));
}
function addDays(value: string, days: number) {
  const date = new Date(`${value}T12:00:00Z`); date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function fmt(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}


export async function GET(request: Request) {
  if (await getStaffRole() !== "admin") return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  const { searchParams } = new URL(request.url);
  const weekStart = searchParams.get("week_start") ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) return NextResponse.json({ error: "Date de début de semaine invalide." }, { status: 400 });

  const weekEnd = addDays(weekStart, 7);
  const start = parisMidnight(weekStart);
  const end = parisMidnight(weekEnd);
  const supabase = await createServerClient();
  const [{ data: employees, error: employeeError }, { data: shifts, error: shiftError }, { data: extras, error: extraError }, { data: timeEntries, error: timeEntryError }] = await Promise.all([
    supabase.from("staff_employees").select("id, first_name, last_name, email, department").eq("is_active", true).order("last_name"),
    supabase.from("staff_shifts").select("id, employee_id, starts_at, ends_at").eq("status", "published").lt("starts_at", end.toISOString()).gt("ends_at", start.toISOString()),
    supabase.from("staff_extra_slots").select("assigned_employee_id, starts_at, ends_at").eq("status", "assigned").lt("starts_at", end.toISOString()).gt("ends_at", start.toISOString()),
    supabase.from("staff_time_entries").select("shift_id, actual_starts_at, actual_ends_at, status").eq("status", "approved"),
  ]);
  const error = employeeError || shiftError || extraError || timeEntryError;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const legacyExtras = await dropExtrasWithShift(supabase, extras ?? [], (item) => item.assigned_employee_id);

  // Ne compte que la partie du service située dans la semaine sélectionnée.
  const approvedByShift = new Map((timeEntries ?? []).map((entry) => [entry.shift_id, entry]));
  const summaries = (employees ?? []).map((employee) => {
    const items = [
      ...(shifts ?? []).filter((item) => item.employee_id === employee.id).map((item) => { const actual = approvedByShift.get(item.id); return { starts_at: actual?.actual_starts_at ?? item.starts_at, ends_at: actual?.actual_ends_at ?? item.ends_at }; }),
      ...legacyExtras.filter((item) => item.assigned_employee_id === employee.id),
    ];
    const minutes = items.reduce((total, item) => {
      const from = Math.max(new Date(item.starts_at).getTime(), start.getTime());
      const to = Math.min(new Date(item.ends_at).getTime(), end.getTime());
      return total + Math.max(0, Math.round((to - from) / 60000));
    }, 0);
    return {
      id: employee.id,
      first_name: employee.first_name,
      last_name: employee.last_name,
      email: employee.email,
      department: employee.department,
      minutes,
      shifts_count: items.length,
    };
  }).sort((a, b) => (a.department ?? "salle").localeCompare(b.department ?? "salle") || a.last_name.localeCompare(b.last_name));

  return NextResponse.json({ week_start: weekStart, week_end: addDays(weekStart, 6), employees: summaries });
}

export async function POST(request: Request) {
  if (await getStaffRole() !== "admin") return NextResponse.json({ error: "Accès interdit." }, { status: 403 });
  if (!process.env.RESEND_API_KEY) return NextResponse.json({ error: "RESEND_API_KEY n'est pas configurée dans Vercel." }, { status: 503 });
  const body = await request.json().catch(() => null);
  const weekStart = typeof body?.week_start === "string" ? body.week_start : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) return NextResponse.json({ error: "Date de début de semaine invalide." }, { status: 400 });
  // Facultatif : envoyer à un seul salarié
  const onlyEmployee = typeof body?.employee_id === "string" ? body.employee_id : null;
  const weekEnd = addDays(weekStart, 7);
  const start = parisMidnight(weekStart);
  const end = parisMidnight(weekEnd);
  const supabase = await createServerClient();
  let employeesQuery = supabase.from("staff_employees").select("id, first_name, last_name, email, department").eq("is_active", true).not("email", "is", null).order("last_name");
  if (onlyEmployee) employeesQuery = employeesQuery.eq("id", onlyEmployee);
  const [{ data: employees, error: employeeError }, { data: shifts, error: shiftError }, { data: extras, error: extraError }, { data: timeEntries, error: timeEntryError }] = await Promise.all([
    employeesQuery,
    supabase.from("staff_shifts").select("id, employee_id, starts_at, ends_at, notes").eq("status", "published").lt("starts_at", end.toISOString()).gt("ends_at", start.toISOString()),
    supabase.from("staff_extra_slots").select("assigned_employee_id, starts_at, ends_at, description").eq("status", "assigned").lt("starts_at", end.toISOString()).gt("ends_at", start.toISOString()),
    supabase.from("staff_time_entries").select("shift_id, actual_starts_at, actual_ends_at, status").eq("status", "approved"),
  ]);
  const error = employeeError || shiftError || extraError || timeEntryError;
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const legacyExtras = await dropExtrasWithShift(supabase, extras ?? [], (item) => item.assigned_employee_id);
  const approvedByShift = new Map((timeEntries ?? []).map((entry) => [entry.shift_id, entry]));
  const results: { department: string; sent: number; failed: number; skipped: number }[] = [];
  for (const department of ["cuisine", "salle"] as const) {
    const team = (employees ?? []).filter((employee) => employee.department === department);
    let sent = 0, failed = 0, skipped = 0;
    for (const employee of team) {
      if (!employee.email) { skipped++; continue; }
      const items = [
        ...(shifts ?? []).filter((item) => item.employee_id === employee.id).map((item) => { const actual = approvedByShift.get(item.id); return ({ starts_at: actual?.actual_starts_at ?? item.starts_at, ends_at: actual?.actual_ends_at ?? item.ends_at, detail: item.notes ?? (actual ? "Heures réalisées validées" : "Service prévu"), kind: "service" as const }); }),
        ...legacyExtras.filter((item) => item.assigned_employee_id === employee.id).map((item) => ({ starts_at: item.starts_at, ends_at: item.ends_at, detail: item.description ?? "Service supplémentaire", kind: "extra" as const })),
      ].sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
      const rows = items.map((item) => `<tr><td style="padding:9px;border-bottom:1px solid #eee">${fmt(item.starts_at)}</td><td style="padding:9px;border-bottom:1px solid #eee">${new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", hour: "2-digit", minute: "2-digit" }).format(new Date(item.ends_at))}</td><td style="padding:9px;border-bottom:1px solid #eee">${item.detail}</td></tr>`).join("");
      try {
        const totalMinutes = items.reduce((total, item) => total + Math.max(0, Math.round((new Date(item.ends_at).getTime() - new Date(item.starts_at).getTime()) / 60000)), 0);
        const pdf = await createStaffWeeklyCalendarPdf({
          employeeName: `${employee.first_name} ${employee.last_name}`,
          weekStart,
          items,
          totalMinutes,
        });
        const result = await resend.emails.send({
          from: FROM, to: employee.email,
          subject: `Ton planning – semaine du ${new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "long" }).format(start)}`,
          html: `<div style="font-family:Arial,sans-serif;color:#292524;max-width:650px;margin:auto"><h2>Bonjour ${employee.first_name},</h2><p>Voici ton planning pour la semaine du ${weekStart} au ${addDays(weekStart, 6)}.</p><p><strong>Volume horaire prévu : ${Math.floor(totalMinutes / 60)} h${totalMinutes % 60 ? ` ${String(totalMinutes % 60).padStart(2, "0")}` : ""}.</strong></p><p>Tu trouveras en pièce jointe le calendrier hebdomadaire au format PDF, avec tes services et les éventuels services supplémentaires attribués.</p>${items.length ? `<table style="width:100%;border-collapse:collapse;text-align:left"><thead><tr><th style="padding:9px">Début</th><th style="padding:9px">Fin</th><th style="padding:9px">Précision</th></tr></thead><tbody>${rows}</tbody></table>` : "<p>Aucun service publié pour cette semaine.</p>"}<p>À bientôt à la guinguette !</p></div>`,
          attachments: [{ filename: `planning-${weekStart}.pdf`, content: pdf.toString("base64") }],
        });
        if (result.error) failed++; else sent++;
      } catch { failed++; }
    }
    results.push({ department, sent, failed, skipped });
  }
  if (onlyEmployee && !(employees ?? []).length) return NextResponse.json({ error: "Salarié introuvable, inactif ou sans e-mail." }, { status: 404 });
  return NextResponse.json({ ok: true, week_start: weekStart, results });
}
