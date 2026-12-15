"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";

type Employee = { id: string; first_name: string; last_name: string; is_active: boolean };
type Shift = {
  id: string; employee_id: string; starts_at: string; ends_at: string;
  status: "draft" | "published" | "cancelled"; notes: string | null;
};
type ExtraShift = { id: string; employee_id: string; starts_at: string; ends_at: string; status: "assigned"; description: string | null };
type Props = { initialWeek: string; employees: Employee[]; shifts: Shift[]; previousShifts: Shift[]; extras: ExtraShift[] };

const START_HOUR = 8;
const END_HOUR = 27; // Jusqu’à 03:00 pour les services qui se terminent après minuit.
const HOUR_HEIGHT = 64;
const COLORS = ["#166534", "#1d4ed8", "#9a3412", "#7e22ce", "#0f766e", "#be123c", "#475569"];
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toLocalDate = (value: string) => new Date(`${value}T12:00:00`);
const plusDays = (date: Date, amount: number) => { const d = new Date(date); d.setDate(d.getDate() + amount); return d; };
const timeValue = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const minutesOfDay = (iso: string) => { const d = new Date(iso); return d.getHours() * 60 + d.getMinutes(); };
const weekLabel = (start: Date) => `${start.toLocaleDateString("fr-FR", { day: "numeric", month: "long" })} – ${plusDays(start, 6).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" })}`;

export default function StaffCalendar({ initialWeek, employees, shifts, previousShifts, extras }: Props) {
  const router = useRouter();
  const week = initialWeek;
  const [navigating, startNavigation] = useTransition();
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Shift | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({ employee_id: employees[0]?.id ?? "", date: initialWeek, start: "18:00", end: "23:00", notes: "", status: "draft" as "draft" | "published" });

  const weekStart = useMemo(() => toLocalDate(week), [week]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => plusDays(weekStart, i)), [weekStart]);
  const employeeColors = useMemo(() => new Map(employees.map((employee, i) => [employee.id, COLORS[i % COLORS.length]])), [employees]);
  const totalHeight = (END_HOUR - START_HOUR) * HOUR_HEIGHT;

  // Les données viennent du serveur : changer de semaine = recharger la page avec ?semaine=
  function goToWeek(date: Date) {
    setNotice(null);
    startNavigation(() => router.push(`/admin/planning?semaine=${dateKey(date)}`));
  }

  const weekKeys = useMemo(() => new Set(days.map(dateKey)), [days]);
  const weekShifts = useMemo(() => shifts.filter((shift) => weekKeys.has(dateKey(new Date(shift.starts_at)))), [shifts, weekKeys]);
  const drafts = weekShifts.filter((shift) => shift.status === "draft");
  const previousWeekShifts = useMemo(() => {
    const keys = new Set(Array.from({ length: 7 }, (_, i) => dateKey(plusDays(weekStart, i - 7))));
    const activeIds = new Set(employees.map((employee) => employee.id));
    return previousShifts.filter((shift) => keys.has(dateKey(new Date(shift.starts_at))) && activeIds.has(shift.employee_id));
  }, [previousShifts, weekStart, employees]);

  async function copyPreviousWeek() {
    // Décale chaque horaire de 7 jours en heure locale (gère le changement d'heure)
    const plusWeek = (iso: string) => { const d = new Date(iso); d.setDate(d.getDate() + 7); return d.toISOString(); };
    const existing = new Set(weekShifts.map((shift) => `${shift.employee_id}|${new Date(shift.starts_at).getTime()}`));
    const copies = previousWeekShifts
      .map((shift) => ({ employee_id: shift.employee_id, starts_at: plusWeek(shift.starts_at), ends_at: plusWeek(shift.ends_at), notes: shift.notes, status: "draft" as const }))
      .filter((shift) => !existing.has(`${shift.employee_id}|${new Date(shift.starts_at).getTime()}`));
    if (!copies.length) { setNotice({ type: "error", text: "Rien à copier : tous les horaires de la semaine précédente sont déjà présents." }); return; }
    const question = weekShifts.length
      ? `Cette semaine contient déjà ${weekShifts.length} horaire(s). Ajouter ${copies.length} horaire(s) copié(s) de la semaine précédente, en brouillon ?`
      : `Copier ${copies.length} horaire(s) de la semaine précédente, en brouillon ?`;
    if (!window.confirm(question)) return;
    setBusy(true); setNotice(null);
    const response = await fetch("/api/admin/staff-shifts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shifts: copies }) });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) { setNotice({ type: "error", text: result.error || "Copie impossible." }); return; }
    setNotice({ type: "success", text: `${result.created ?? copies.length} horaire(s) copié(s) en brouillon. Vérifie-les puis clique sur « Publier la semaine ».` });
    router.refresh();
  }

  async function publishWeek() {
    if (!drafts.length) return;
    if (!window.confirm(`Publier ${drafts.length} horaire(s) ? Ils deviendront visibles par les salariés concernés.`)) return;
    setBusy(true); setNotice(null);
    const response = await fetch("/api/admin/staff-shifts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "publish", ids: drafts.map((shift) => shift.id) }) });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) { setNotice({ type: "error", text: result.error || "Publication impossible." }); return; }
    setNotice({ type: "success", text: `${result.published ?? drafts.length} horaire(s) publié(s). Pense à envoyer le planning par e-mail depuis « Synthèse e-mail ».` });
    router.refresh();
  }

  function openNew(date: Date) {
    setEditing(null);
    setForm({ employee_id: employees[0]?.id ?? "", date: dateKey(date), start: "18:00", end: "23:00", notes: "", status: "draft" });
    setMessage(""); setModalOpen(true);
  }
  function openEdit(shift: Shift) {
    setEditing(shift);
    setForm({ employee_id: shift.employee_id, date: dateKey(new Date(shift.starts_at)), start: timeValue(shift.starts_at), end: timeValue(shift.ends_at), notes: shift.notes ?? "", status: shift.status === "published" ? "published" : "draft" });
    setMessage(""); setModalOpen(true);
  }
  async function saveShift(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form.employee_id || form.end === form.start) { setMessage("Vérifie le salarié et les horaires. Pour un service après minuit, indique une heure de fin inférieure à l’heure de début."); return; }
    setBusy(true); setMessage("");
    const payload = {
      ...(editing ? { id: editing.id } : {}),
      employee_id: form.employee_id,
      starts_at: new Date(`${form.date}T${form.start}:00`).toISOString(),
      ends_at: new Date(`${form.date}T${form.end}:00`).getTime() <= new Date(`${form.date}T${form.start}:00`).getTime()
        ? new Date(new Date(`${form.date}T${form.end}:00`).getTime() + 24 * 60 * 60 * 1000).toISOString()
        : new Date(`${form.date}T${form.end}:00`).toISOString(),
      notes: form.notes.trim() || null,
      status: form.status,
    };
    const response = await fetch("/api/admin/staff-shifts", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) { setMessage(result.error || "Enregistrement impossible."); return; }
    setModalOpen(false); router.refresh();
  }
  async function deleteShift() {
    if (!editing || !window.confirm("Supprimer ce créneau ?")) return;
    setBusy(true);
    const response = await fetch("/api/admin/staff-shifts", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: editing.id }) });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) { setMessage(result.error || "Suppression impossible."); return; }
    setModalOpen(false); router.refresh();
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 p-4 sm:p-5">
        <div className="flex items-center gap-2">
          <button onClick={() => goToWeek(plusDays(weekStart, -7))} disabled={navigating} className="rounded-lg border px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50" aria-label="Semaine précédente">‹</button>
          <button onClick={() => goToWeek(new Date())} disabled={navigating} className="rounded-lg border px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50">Aujourd'hui</button>
          <button onClick={() => goToWeek(plusDays(weekStart, 7))} disabled={navigating} className="rounded-lg border px-3 py-2 text-sm hover:bg-stone-50 disabled:opacity-50" aria-label="Semaine suivante">›</button>
        </div>
        <h2 className="text-base font-semibold capitalize text-stone-800">{weekLabel(weekStart)}{navigating && <span className="ml-2 text-xs font-normal normal-case text-stone-400">Chargement…</span>}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => void copyPreviousWeek()} disabled={busy || navigating || !previousWeekShifts.length} title={previousWeekShifts.length ? `${previousWeekShifts.length} horaire(s) la semaine précédente` : "Aucun horaire la semaine précédente"} className="rounded-full border border-stone-300 px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40">Copier la semaine précédente</button>
          <button onClick={() => void publishWeek()} disabled={busy || navigating || !drafts.length} className="rounded-full border border-emerald-800 px-4 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:border-stone-300 disabled:text-stone-400">{drafts.length ? `Publier la semaine (${drafts.length})` : weekShifts.length ? "Semaine publiée ✓" : "Rien à publier"}</button>
          <button onClick={() => openNew(weekStart)} disabled={!employees.length} className="rounded-full bg-emerald-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-40">+ Ajouter un horaire</button>
        </div>
      </div>
      {drafts.length > 0 && !notice && <p className="border-b border-amber-100 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">{drafts.length} horaire(s) en brouillon cette semaine : les salariés ne les voient pas encore.</p>}
      {notice && <p role="status" className={`border-b px-4 py-2.5 text-sm ${notice.type === "success" ? "border-emerald-100 bg-emerald-50 text-emerald-900" : "border-red-100 bg-red-50 text-red-800"}`}>{notice.text}</p>}

      {!employees.length ? (
        <div className="p-10 text-center">
          <p className="font-medium text-stone-800">Aucun salarié actif</p>
          <p className="mt-1 text-sm text-stone-500">Crée d'abord les fiches salariés dans Supabase.</p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-3 border-b border-stone-100 px-4 py-3">
            {employees.map((employee) => <span key={employee.id} className="inline-flex items-center gap-2 text-xs text-stone-600"><i className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: employeeColors.get(employee.id) }} />{employee.first_name} {employee.last_name}</span>)}
            <span className="inline-flex items-center gap-1 text-xs text-amber-800"><i className="h-2.5 w-2.5 rounded-sm bg-amber-300" /> Extra attribué</span>
            <span className="ml-auto text-xs text-stone-400">Cliquer sur un horaire pour le modifier</span>
          </div>
          <div className="overflow-x-auto">
            <div className="min-w-[900px]">
              <div className="grid grid-cols-[58px_repeat(7,minmax(0,1fr))] border-b border-stone-200">
                <div className="p-2" />
                {days.map((day) => <button key={dateKey(day)} onClick={() => openNew(day)} className="border-l border-stone-100 px-1 py-3 text-center hover:bg-stone-50"><span className="block text-[11px] uppercase text-stone-400">{day.toLocaleDateString("fr-FR", { weekday: "short" })}</span><span className={`mt-1 inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${dateKey(day) === dateKey(new Date()) ? "bg-emerald-800 text-white" : "text-stone-800"}`}>{day.getDate()}</span></button>)}
              </div>
              <div className="grid grid-cols-[58px_repeat(7,minmax(0,1fr))]">
                <div className="relative" style={{ height: totalHeight }}>{Array.from({ length: END_HOUR - START_HOUR }, (_, i) => <span key={i} className="absolute right-2 -translate-y-1/2 text-[10px] text-stone-400" style={{ top: i * HOUR_HEIGHT }}>{pad((START_HOUR + i) % 24)}:00</span>)}</div>
                {days.map((day) => {
                  const key = dateKey(day);
                  const dayShifts = shifts.filter((shift) => dateKey(new Date(shift.starts_at)) === key);
                  const dayExtras = extras.filter((extra) => dateKey(new Date(extra.starts_at)) === key);
                  return <div key={key} className="relative border-l border-stone-100" style={{ height: totalHeight }}>
                    {Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => <div key={i} className="absolute inset-x-0 border-t border-stone-100" style={{ top: i * HOUR_HEIGHT }} />)}
                    {dayShifts.map((shift) => {
                      const start = minutesOfDay(shift.starts_at); let end = minutesOfDay(shift.ends_at);
                      if (new Date(shift.ends_at).toDateString() !== new Date(shift.starts_at).toDateString()) end += 1440;
                      const top = Math.max(0, ((start - START_HOUR * 60) / 60) * HOUR_HEIGHT);
                      const height = Math.max(25, ((end - start) / 60) * HOUR_HEIGHT - 2);
                      const employee = employees.find((item) => item.id === shift.employee_id);
                      const color = employeeColors.get(shift.employee_id) ?? "#475569";
                      return <button key={shift.id} onClick={() => openEdit(shift)} className="absolute inset-x-1 z-10 overflow-hidden rounded-md px-1.5 py-1 text-left text-[10px] leading-tight text-white shadow-sm hover:brightness-95" style={{ top, height, backgroundColor: color, opacity: shift.status === "draft" ? 0.78 : 1 }} title={`${employee?.first_name ?? "Salarié"} · ${timeValue(shift.starts_at)}–${timeValue(shift.ends_at)}`}>
                        <span className="block truncate font-semibold">{employee?.first_name} {employee?.last_name}</span><span className="block">{timeValue(shift.starts_at)}–{timeValue(shift.ends_at)}{new Date(shift.ends_at).toDateString() !== new Date(shift.starts_at).toDateString() ? " (+1j)" : ""}</span><span className="block truncate">{shift.status === "published" ? "Publié" : "Brouillon"}{shift.notes ? ` · ${shift.notes}` : ""}</span>
                      </button>;
                    })}
                    {dayExtras.map((extra) => {
                      const start = minutesOfDay(extra.starts_at); let end = minutesOfDay(extra.ends_at);
                      if (new Date(extra.ends_at).toDateString() !== new Date(extra.starts_at).toDateString()) end += 1440;
                      const top = Math.max(0, ((start - START_HOUR * 60) / 60) * HOUR_HEIGHT);
                      const height = Math.max(25, ((end - start) / 60) * HOUR_HEIGHT - 2);
                      const employee = employees.find((item) => item.id === extra.employee_id);
                      return <div key={`extra-${extra.id}`} className="absolute inset-x-1 z-20 overflow-hidden rounded-md border border-amber-700 bg-amber-100 px-1.5 py-1 text-left text-[10px] leading-tight text-amber-950 shadow-sm" style={{ top, height }} title={`${employee?.first_name ?? "Salarié"} · Extra · ${timeValue(extra.starts_at)}–${timeValue(extra.ends_at)}`}>
                        <span className="block truncate font-bold">{employee?.first_name} {employee?.last_name} · EXTRA</span>
                        <span className="block">{timeValue(extra.starts_at)}–{timeValue(extra.ends_at)}</span>
                        {extra.description && <span className="block truncate">{extra.description}</span>}
                      </div>;
                    })}
                  </div>;
                })}
              </div>
            </div>
          </div>
        </>
      )}
      <div className="border-t border-stone-100 px-4 py-3 text-xs text-stone-400">La grille couvre les services jusqu’à 03:00. Les horaires sont enregistrés au quart d'heure. Les créneaux en brouillon ne sont pas visibles par les salariés.</div>

      {modalOpen && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }}>
        <form onSubmit={saveShift} className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl">
          <div className="flex items-start justify-between"><div><p className="text-xs uppercase tracking-widest text-emerald-800">Planning équipe</p><h3 className="mt-1 text-xl font-semibold text-stone-900">{editing ? "Modifier l'horaire" : "Ajouter un horaire"}</h3></div><button type="button" onClick={() => setModalOpen(false)} className="text-2xl leading-none text-stone-400" aria-label="Fermer">×</button></div>
          <label className="block text-sm font-medium text-stone-700">Salarié<select required value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5"><option value="">Choisir…</option>{employees.map((employee) => <option key={employee.id} value={employee.id}>{employee.first_name} {employee.last_name}</option>)}</select></label>
          <label className="block text-sm font-medium text-stone-700">Date<input required type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5" /></label>
          <div className="grid grid-cols-2 gap-3"><label className="text-sm font-medium text-stone-700">Début<input required type="time" step={900} value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5" /></label><label className="text-sm font-medium text-stone-700">Fin<input required type="time" step={900} value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5" /></label></div>
          <label className="block text-sm font-medium text-stone-700">Note (facultatif)<input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={300} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5" placeholder="Ex. : renfort terrasse" /></label>
          <label className="block text-sm font-medium text-stone-700">Publication<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as "draft" | "published" })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5"><option value="draft">Brouillon — non visible</option><option value="published">Publié — visible par le salarié</option></select></label>
          {message && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>}
          <div className="flex flex-wrap justify-between gap-2 pt-2">{editing ? <button type="button" onClick={deleteShift} disabled={busy} className="rounded-lg px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50">Supprimer</button> : <span /> }<div className="ml-auto flex gap-2"><button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border px-4 py-2 text-sm">Annuler</button><button disabled={busy} className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Enregistrement…" : "Enregistrer"}</button></div></div>
        </form>
      </div>}
    </section>
  );
}
