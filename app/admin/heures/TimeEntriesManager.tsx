"use client";

import { useCallback, useEffect, useState } from "react";

type Entry = {
  id: string; shift_id: string; employee_id: string; actual_starts_at: string; actual_ends_at: string;
  status: string; employee_note: string | null; admin_note: string | null; submitted_at: string;
  staff_employees: { first_name: string; last_name: string; email: string | null } | null;
  staff_shifts: { starts_at: string; ends_at: string; notes: string | null } | null;
};
const fmt = (value: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(value));
const hhmm = (value: string) => new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(value));
const minutesBetween = (start: string, end: string) => Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000);
// Écart entre la durée réalisée et la durée prévue, ex. « +30 min » ou « −1 h 15 »
function gap(entry: { actual_starts_at: string; actual_ends_at: string; staff_shifts: { starts_at: string; ends_at: string } | null }) {
  if (!entry.staff_shifts) return null;
  const diff = minutesBetween(entry.actual_starts_at, entry.actual_ends_at) - minutesBetween(entry.staff_shifts.starts_at, entry.staff_shifts.ends_at);
  if (diff === 0) return { text: "Conforme au planning", tone: "text-emerald-800" };
  const abs = Math.abs(diff); const h = Math.floor(abs / 60), m = abs % 60;
  return { text: `${diff > 0 ? "+" : "−"}${h ? `${h} h ${m ? String(m).padStart(2, "0") : ""}` : `${m} min`} par rapport au planning`, tone: diff > 0 ? "text-amber-800" : "text-sky-800" };
}
const duration = (start: string, end: string) => { const mins = Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000); return `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, "0")}`; };

export default function TimeEntriesManager() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const refresh = useCallback(async () => {
    setLoading(true);
    try { const response = await fetch("/api/admin/staff/time-entries", { cache: "no-store" }); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Chargement impossible."); setEntries(data.entries ?? []); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Erreur de chargement."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function decide(entry: Entry, status: "approved" | "rejected") {
    setBusy(entry.id); setMessage("");
    try {
      const response = await fetch("/api/admin/staff/time-entries", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: entry.id, status, admin_note: notes[entry.id] ?? "" }) });
      const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || "Validation impossible.");
      setMessage(status === "approved" ? "Heures validées." : "Déclaration refusée."); await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Erreur."); }
    finally { setBusy(null); }
  }

  const pending = entries.filter((entry) => entry.status === "pending");
  const processed = entries.filter((entry) => entry.status !== "pending");
  return <div className="space-y-6">
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-xl font-semibold text-stone-900">À valider</h2><p className="mt-1 text-sm text-stone-500">Compare les horaires prévus et les heures déclarées.</p></div><button onClick={() => void refresh()} className="rounded-full border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50">Actualiser</button></div>
      {loading ? <p className="py-8 text-sm text-stone-500">Chargement…</p> : pending.length === 0 ? <p className="py-8 text-sm text-stone-500">Aucune déclaration en attente.</p> : <div className="mt-5 space-y-4">{pending.map((entry) => <article key={entry.id} className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold text-stone-900">{entry.staff_employees ? `${entry.staff_employees.first_name} ${entry.staff_employees.last_name}` : "Salarié"}</h3><p className="text-sm text-stone-500">{entry.staff_shifts ? fmt(entry.staff_shifts.starts_at) : "Service"}</p></div><span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">En attente</span></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-lg bg-white p-3"><p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Prévu</p><p className="mt-1 font-semibold text-stone-800">{entry.staff_shifts ? `${fmt(entry.staff_shifts.starts_at)} – ${hhmm(entry.staff_shifts.ends_at)}` : "—"}</p></div><div className="rounded-lg bg-white p-3"><p className="text-xs font-semibold uppercase tracking-wide text-stone-500">Réalisé · {duration(entry.actual_starts_at, entry.actual_ends_at)}</p><p className="mt-1 font-semibold text-stone-800">{fmt(entry.actual_starts_at)} – {hhmm(entry.actual_ends_at)}</p></div></div>
        {(() => { const g = gap(entry); return g && <p className={`mt-2 text-sm font-semibold ${g.tone}`}>{g.text}</p>; })()}
        {entry.employee_note && <p className="mt-3 rounded-lg bg-white p-3 text-sm text-stone-700"><strong>Commentaire salarié :</strong> {entry.employee_note}</p>}
        <label className="mt-3 block text-sm text-stone-600">Commentaire admin (facultatif)<textarea rows={2} value={notes[entry.id] ?? ""} onChange={(e) => setNotes((current) => ({ ...current, [entry.id]: e.target.value }))} className="mt-1 block w-full rounded-lg border border-stone-300 bg-white px-3 py-2" placeholder="Obligatoire en cas de refus : ce que le salarié doit corriger" /></label>
        <div className="mt-3 flex flex-wrap gap-2"><button disabled={busy === entry.id} onClick={() => void decide(entry, "approved")} className="rounded-full bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Valider les heures</button><button disabled={busy === entry.id} onClick={() => void decide(entry, "rejected")} className="rounded-full border border-rose-300 px-4 py-2 text-sm font-semibold text-rose-800 disabled:opacity-50">Refuser / demander correction</button></div>
      </article>)}</div>}
    </section>
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7"><h2 className="text-xl font-semibold text-stone-900">Historique</h2>{processed.length === 0 ? <p className="mt-3 text-sm text-stone-500">Aucune déclaration traitée.</p> : <div className="mt-4 divide-y divide-stone-100">{processed.map((entry) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><div><p className="font-medium text-stone-800">{entry.staff_employees ? `${entry.staff_employees.first_name} ${entry.staff_employees.last_name}` : "Salarié"} · {entry.staff_shifts ? fmt(entry.staff_shifts.starts_at) : "Service"}</p><p className="text-stone-500">{duration(entry.actual_starts_at, entry.actual_ends_at)} déclarées</p>{entry.admin_note && <p className="mt-1 text-stone-500">Commentaire : {entry.admin_note}</p>}</div><span className={`rounded-full px-3 py-1 text-xs font-semibold ${entry.status === "approved" ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"}`}>{entry.status === "approved" ? "Validées" : "Refusées"}</span></div>)}</div>}</section>
    {message && <p role="status" className="rounded-xl bg-stone-100 p-3 text-sm text-stone-700">{message}</p>}
  </div>;
}
