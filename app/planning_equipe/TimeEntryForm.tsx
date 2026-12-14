"use client";

import { useEffect, useState } from "react";

type Shift = { id: string; starts_at: string; ends_at: string; notes: string | null };
type Entry = { id: string; shift_id: string; actual_starts_at: string; actual_ends_at: string; status: string; employee_note: string | null; admin_note: string | null };

const time = (value: string) => new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "short" }).format(new Date(value));
const toLocalInput = (value: string) => { const d = new Date(value); const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return local.toISOString().slice(0, 16); };
const fromLocalInput = (value: string) => new Date(value).toISOString();
const labels: Record<string, string> = { pending: "En attente de validation", approved: "Validées", rejected: "À corriger" };

export default function TimeEntryForm({ shifts }: { shifts: Shift[] }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  useEffect(() => { void fetch("/api/staff/time-entries", { cache: "no-store" }).then((r) => r.json()).then((d) => setEntries(Array.isArray(d.entries) ? d.entries : [])).catch(() => undefined); }, []);
  const [values, setValues] = useState<Record<string, { start: string; end: string; note: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const now = Date.now();
  const completed = shifts.filter((shift) => new Date(shift.ends_at).getTime() <= now).sort((a, b) => b.starts_at.localeCompare(a.starts_at));

  async function submit(shift: Shift, entry?: Entry) {
    const current = values[shift.id] ?? { start: toLocalInput(entry?.actual_starts_at ?? shift.starts_at), end: toLocalInput(entry?.actual_ends_at ?? shift.ends_at), note: entry?.employee_note ?? "" };
    if (!current.start || !current.end || new Date(current.end) <= new Date(current.start)) { setMessage("L'heure de fin doit être postérieure à l'heure de début."); return; }
    setBusy(shift.id); setMessage("");
    try {
      const response = await fetch("/api/staff/time-entries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shift_id: shift.id, actual_starts_at: fromLocalInput(current.start), actual_ends_at: fromLocalInput(current.end), employee_note: current.note }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Envoi impossible.");
      setMessage("Déclaration envoyée à l'administration.");
      const refreshed = await fetch("/api/staff/time-entries", { cache: "no-store" }).then((r) => r.json());
      setEntries(Array.isArray(refreshed.entries) ? refreshed.entries : []);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Erreur lors de l'envoi."); }
    finally { setBusy(null); }
  }

  if (!completed.length) return null;
  return <section className="mt-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
    <h2 className="text-xl font-semibold text-stone-900">Déclarer mes heures réalisées</h2>
    <p className="mt-1 text-sm text-stone-500">Après chaque service, ajuste tes horaires réels puis envoie-les pour validation.</p>
    <div className="mt-4 space-y-4">{completed.map((shift) => {
      const entry = entries.find((item) => item.shift_id === shift.id);
      const locked = entry?.status === "approved";
      const current = values[shift.id] ?? { start: toLocalInput(entry?.actual_starts_at ?? shift.starts_at), end: toLocalInput(entry?.actual_ends_at ?? shift.ends_at), note: entry?.employee_note ?? "" };
      return <article key={shift.id} className="rounded-xl border border-stone-200 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold text-stone-800">{time(shift.starts_at)} – {time(shift.ends_at)}</p>{entry && <span className={`rounded-full px-3 py-1 text-xs font-semibold ${entry.status === "approved" ? "bg-emerald-100 text-emerald-800" : entry.status === "pending" ? "bg-amber-100 text-amber-800" : "bg-rose-100 text-rose-800"}`}>{labels[entry.status] ?? entry.status}</span>}</div>
        {shift.notes && <p className="mt-1 text-xs text-stone-500">{shift.notes}</p>}
        <div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-sm text-stone-600">Début réel<input disabled={locked || entry?.status === "pending"} type="datetime-local" value={current.start} onChange={(e) => setValues((v) => ({ ...v, [shift.id]: { ...current, start: e.target.value } }))} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 disabled:bg-stone-100" /></label><label className="text-sm text-stone-600">Fin réelle<input disabled={locked || entry?.status === "pending"} type="datetime-local" value={current.end} onChange={(e) => setValues((v) => ({ ...v, [shift.id]: { ...current, end: e.target.value } }))} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 disabled:bg-stone-100" /></label></div>
        <label className="mt-3 block text-sm text-stone-600">Commentaire (facultatif)<textarea disabled={locked || entry?.status === "pending"} rows={2} value={current.note} onChange={(e) => setValues((v) => ({ ...v, [shift.id]: { ...current, note: e.target.value } }))} className="mt-1 block w-full rounded-lg border border-stone-300 px-3 py-2 text-stone-900 disabled:bg-stone-100" placeholder="Ex. : départ 30 minutes plus tard…" /></label>
        {entry?.admin_note && <p className="mt-2 rounded-lg bg-rose-50 p-2 text-sm text-rose-800">Retour admin : {entry.admin_note}</p>}
        {entry?.status !== "pending" && !locked && <button disabled={busy === shift.id} onClick={() => void submit(shift, entry)} className="mt-3 rounded-full bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === shift.id ? "Envoi…" : entry?.status === "rejected" ? "Renvoyer la déclaration" : "Soumettre mes heures"}</button>}
        {entry?.status === "pending" && <p className="mt-3 text-sm text-amber-800">Ta déclaration est en cours de validation par un administrateur.</p>}
        {locked && <p className="mt-3 text-sm text-emerald-800">Déclaration validée. Pour toute correction, contacte un administrateur.</p>}
      </article>;
    })}</div>
    {message && <p role="status" className="mt-3 rounded-lg bg-stone-100 p-3 text-sm text-stone-700">{message}</p>}
  </section>;
}
