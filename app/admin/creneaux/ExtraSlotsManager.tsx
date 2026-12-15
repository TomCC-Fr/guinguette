"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";

type RequestContext = {
  weekly_hours: number;
  week_start: string;
  week_end: string;
  previous: { starts_at: string; ends_at: string } | null;
  next: { starts_at: string; ends_at: string } | null;
};
type Slot = { id: string; starts_at: string; ends_at: string; status: string; department: "cuisine" | "salle"; description: string | null; staff_extra_requests?: { id: string; status: string; staff_employees: { first_name: string; last_name: string } | null; context?: RequestContext }[] };
const localInput = (date: Date) => { const pad = (n: number) => String(n).padStart(2, "0"); return `${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`; };
const fmt = (value: string) => new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(value));
const fmtRange = (item: { starts_at: string; ends_at: string }) => {
  const date = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Paris" }).format(new Date(item.starts_at));
  const time = (value: string) => new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" }).format(new Date(value));
  return `${date} · ${time(item.starts_at)}–${time(item.ends_at)}`;
};

export default function ExtraSlotsManager() {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [start, setStart] = useState(() => { const d = new Date(); d.setDate(d.getDate()+1); d.setHours(18,0,0,0); return localInput(d); });
  const [end, setEnd] = useState(() => { const d = new Date(); d.setDate(d.getDate()+1); d.setHours(23,0,0,0); return localInput(d); });
  const [description, setDescription] = useState("");
  const [department, setDepartment] = useState<"cuisine" | "salle">("salle");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPast, setShowPast] = useState(false);

  const refresh = useCallback(async () => { const r = await fetch("/api/admin/staff-extra-slots", { cache: "no-store" }); const j = await r.json(); if (r.ok) setSlots(j.slots ?? []); else setMessage(j.error); }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function createSlot(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    const r = await fetch("/api/admin/staff-extra-slots", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ starts_at: new Date(start).toISOString(), ends_at: new Date(end).toISOString(), description: description.trim() || null, department }) });
    const j = await r.json(); setMessage(r.ok ? (j.notification_warning || `Créneau publié. ${j.notified ?? 0} e-mail(s) envoyé(s).`) : j.error || "Erreur."); setBusy(false);
    if (r.ok) { setDescription(""); await refresh(); }
  }

  async function reviewRequest(request_id: string, status: "approved" | "rejected") {
    const r = await fetch("/api/admin/staff-extra-slots", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ request_id, status }) });
    const j = await r.json(); setMessage(r.ok ? (j.notification_warning || `${status === "approved" ? "Demande acceptée" : "Demande refusée"}. ${j.notification_sent ? "E-mail envoyé." : "Notification e-mail non envoyée."}`) : j.error || "Erreur.");
    if (r.ok) await refresh();
  }

  async function setStatus(id: string, status: "open" | "cancelled") {
    const r = await fetch("/api/admin/staff-extra-slots", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, status }) });
    const j = await r.json(); setMessage(r.ok ? "Créneau mis à jour." : j.error || "Erreur."); if (r.ok) await refresh();
  }

  async function updateSlotDepartment(id: string, department: "cuisine" | "salle") {
    const r = await fetch("/api/admin/staff-extra-slots", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, department }) });
    const j = await r.json(); setMessage(r.ok ? "Service du créneau mis à jour." : j.error || "Erreur."); if (r.ok) await refresh();
  }

  // Regroupe les créneaux : demandes à traiter d'abord, puis à venir, puis passés / annulés
  const now = Date.now();
  const hasPending = (slot: Slot) => slot.status === "open" && (slot.staff_extra_requests ?? []).some((r) => r.status === "pending");
  const isPast = (slot: Slot) => slot.status === "cancelled" || new Date(slot.ends_at).getTime() < now;
  const byDate = (a: Slot, b: Slot) => a.starts_at.localeCompare(b.starts_at);
  const groups = [
    { key: "todo", label: "Demandes à traiter", items: slots.filter(hasPending).sort(byDate) },
    { key: "open", label: "Ouverts, sans demande", items: slots.filter((s) => !isPast(s) && s.status === "open" && !hasPending(s)).sort(byDate) },
    { key: "assigned", label: "Attribués à venir", items: slots.filter((s) => !isPast(s) && s.status === "assigned").sort(byDate) },
    { key: "past", label: "Passés ou annulés", items: slots.filter((s) => isPast(s) && !hasPending(s)) },
  ];

  return <div className="mt-7 grid gap-7 lg:grid-cols-[0.9fr_1.1fr]">
    <form onSubmit={createSlot} className="h-fit space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
      <h2 className="text-xl font-semibold">Ouvrir un créneau</h2>
      <label className="block text-sm font-medium text-stone-700">Début<input required type="datetime-local" step="900" value={start} onChange={e=>setStart(e.target.value)} className="mt-1 w-full rounded-xl border border-stone-300 p-3" /></label>
      <label className="block text-sm font-medium text-stone-700">Fin<input required type="datetime-local" step="900" value={end} onChange={e=>setEnd(e.target.value)} className="mt-1 w-full rounded-xl border border-stone-300 p-3" /></label>
      <label className="block text-sm font-medium text-stone-700">Service<select value={department} onChange={e=>setDepartment(e.target.value as "cuisine" | "salle")} className="mt-1 w-full rounded-xl border border-stone-300 p-3"><option value="salle">Salle</option><option value="cuisine">Cuisine</option></select></label>
      <label className="block text-sm font-medium text-stone-700">Précision (facultatif)<input value={description} onChange={e=>setDescription(e.target.value)} placeholder="Ex. Renfort service terrasse" className="mt-1 w-full rounded-xl border border-stone-300 p-3" /></label>
      <button disabled={busy} className="rounded-full bg-emerald-800 px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Publication…" : "Publier le créneau"}</button>
      <p className="text-xs text-stone-500">Les horaires doivent être définis par tranches de 15 minutes. Les salariés pourront demander le créneau ; il ne sera pas attribué automatiquement.</p>
      {message && <p role="status" className="text-sm text-stone-700">{message}</p>}
    </form>
    <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7"><div className="flex items-center justify-between"><h2 className="text-xl font-semibold">Créneaux publiés</h2><button onClick={()=>void refresh()} className="text-sm underline">Actualiser</button></div>
      {slots.length===0 ? <p className="mt-5 text-sm text-stone-500">Aucun créneau créé.</p> : <div className="mt-4 space-y-6">{groups.map(group => group.items.length > 0 && <div key={group.key}><h3 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-stone-500">{group.label}<span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] text-stone-600">{group.items.length}</span></h3>{group.key === "past" && !showPast ? <button onClick={()=>setShowPast(true)} className="text-sm text-stone-600 underline">Afficher les créneaux passés ou annulés</button> : <div className="space-y-3">{group.items.map(slot=><article key={slot.id} className="rounded-xl border border-stone-200 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="font-semibold capitalize">{fmt(slot.starts_at)} · {slot.department === "cuisine" ? "Cuisine" : "Salle"}</p><p className="text-sm text-stone-600">Fin : {new Intl.DateTimeFormat("fr-FR",{hour:"2-digit",minute:"2-digit"}).format(new Date(slot.ends_at))}</p>{slot.description&&<p className="mt-1 text-sm text-stone-500">{slot.description}</p>}</div><div className="flex flex-wrap items-center gap-2"><select aria-label="Service du créneau" value={slot.department} onChange={e=>void updateSlotDepartment(slot.id, e.target.value as "cuisine" | "salle")} className="rounded-full border border-stone-200 bg-white px-3 py-1 text-xs"><option value="salle">Salle</option><option value="cuisine">Cuisine</option></select><span className="rounded-full bg-stone-100 px-3 py-1 text-xs">{slot.status === "open" ? "Ouvert" : slot.status === "assigned" ? "Attribué" : "Annulé"}</span></div></div>
        {(slot.staff_extra_requests??[]).length>0 && <div className="mt-3 border-t border-stone-100 pt-3"><p className="text-xs font-semibold uppercase text-stone-500">Demandes reçues</p>{slot.staff_extra_requests!.map(req=><div key={req.id} className="mt-3 rounded-lg bg-stone-50 p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{req.staff_employees ? `${req.staff_employees.first_name} ${req.staff_employees.last_name}` : "Salarié"} · {req.status === "pending" ? "En attente" : req.status === "approved" ? "Acceptée" : "Refusée"}</span>{req.status === "pending" && slot.status === "open" && <span className="flex gap-3"><button onClick={()=>void reviewRequest(req.id,"approved")} className="font-semibold text-emerald-800 underline">Accepter</button><button onClick={()=>void reviewRequest(req.id,"rejected")} className="font-semibold text-red-700 underline">Refuser</button></span>}</div>
          {req.status === "pending" && req.context && <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <div className="rounded-md border border-stone-200 bg-white p-2"><p className="text-xs uppercase tracking-wide text-stone-500">Prévu cette semaine</p><p className="mt-1 text-lg font-semibold">{req.context.weekly_hours.toLocaleString("fr-FR")} h</p><p className="text-xs text-stone-500">Hors créneau demandé</p></div>
            <div className="rounded-md border border-stone-200 bg-white p-2"><p className="text-xs uppercase tracking-wide text-stone-500">Service précédent</p><p className="mt-1 font-medium">{req.context.previous ? fmtRange(req.context.previous) : "Aucun service avant"}</p></div>
            <div className="rounded-md border border-stone-200 bg-white p-2"><p className="text-xs uppercase tracking-wide text-stone-500">Service suivant</p><p className="mt-1 font-medium">{req.context.next ? fmtRange(req.context.next) : "Aucun service après"}</p></div>
          </div>}
        </div>)}</div>}
        {slot.status==="open"&&<button onClick={()=>void setStatus(slot.id,"cancelled")} className="mt-3 text-sm font-medium text-red-700 underline">Annuler le créneau</button>}
        {slot.status==="cancelled"&&<button onClick={()=>void setStatus(slot.id,"open")} className="mt-3 text-sm font-medium text-emerald-800 underline">Réouvrir</button>}
      </article>)}</div>}</div>)}</div>}
    </section>
  </div>;
}
