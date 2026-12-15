"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type Shift = { id: string; starts_at: string; ends_at: string; status: string; notes: string | null; kind?: "extra"; extra_status?: "pending" | "approved" };
type Slot = { id: string; starts_at: string; ends_at: string; description: string | null; department?: string };
type RequestItem = { id: string; slot_id: string; status: string; requested_at: string; admin_note: string | null; slot: Slot | null };
type TimeEntry = { id: string; shift_id: string; actual_starts_at: string; actual_ends_at: string; status: "pending" | "approved" | "rejected"; employee_note: string | null; admin_note: string | null };
type PortalData = { shifts: Shift[]; slots: Slot[]; requests: RequestItem[] };
type TimeValues = { start: string; end: string; note: string };

const dateFormat = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const shortDateFormat = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric" });
const timeFormat = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" });
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const parseDateKey = (key: string) => { const [y, m, d] = key.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const keyFromIso = (value: string) => dateKey(new Date(value));
const formatRange = (start: string, end: string) => `${timeFormat.format(new Date(start))} – ${timeFormat.format(new Date(end))}`;
const statusLabel: Record<string, string> = { pending: "En attente", approved: "Acceptée", rejected: "Refusée", cancelled: "Annulée" };
const statusStyle: Record<string, string> = { pending: "bg-amber-100 text-amber-900", approved: "bg-emerald-100 text-emerald-900", rejected: "bg-rose-100 text-rose-900" };

// Convertit une date ISO en valeur locale utilisable par datetime-local.
function toLocalInput(value: string) {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}
function fromLocalInput(value: string) { return new Date(value).toISOString(); }
// Modifie une partie de l'heure sans toucher à la date, même après minuit.
function withTimePart(value: string, part: "hour" | "minute", partValue: string) {
  if (!value) return value;
  return part === "hour"
    ? `${value.slice(0, 11)}${partValue}${value.slice(13)}`
    : `${value.slice(0, 14)}${partValue}`;
}
const hours = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, "0"));
const quarterMinutes = ["00", "15", "30", "45"];
// Les heures réelles suivent la même granularité que le planning : 15 minutes.
function isQuarterHour(value: string) {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getMinutes() % 15 === 0;
}
function mondayOf(date: Date) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return result;
}
function addDays(date: Date, count: number) { const result = new Date(date); result.setDate(result.getDate() + count); return result; }

export default function EmployeePortal() {
  const [data, setData] = useState<PortalData>({ shifts: [], slots: [], requests: [] });
  const [entries, setEntries] = useState<TimeEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()));
  const [selectedDay, setSelectedDay] = useState(() => dateKey(new Date()));
  const [selectedShift, setSelectedShift] = useState<Shift | null>(null);
  const [values, setValues] = useState<TimeValues>({ start: "", end: "", note: "" });

  const refresh = useCallback(async () => {
    setLoading(true);
    setMessage("");
    try {
      const [portalResponse, entriesResponse] = await Promise.all([
        fetch("/api/staff/portal", { cache: "no-store", signal: AbortSignal.timeout(15000) }),
        fetch("/api/staff/time-entries", { cache: "no-store", signal: AbortSignal.timeout(15000) }),
      ]);
      const [portal, timeData] = await Promise.all([portalResponse.json().catch(() => ({})), entriesResponse.json().catch(() => ({}))]);
      if (!portalResponse.ok) throw new Error(portal.error || `Erreur serveur (${portalResponse.status}).`);
      if (!entriesResponse.ok) throw new Error(timeData.error || `Erreur heures (${entriesResponse.status}).`);
      setData({ shifts: Array.isArray(portal.shifts) ? portal.shifts : [], slots: Array.isArray(portal.slots) ? portal.slots : [], requests: Array.isArray(portal.requests) ? portal.requests : [] });
      setEntries(Array.isArray(timeData.entries) ? timeData.entries : []);
    } catch (error) {
      setMessage(`Impossible de charger les données : ${error instanceof Error ? error.message : "Erreur inconnue."}`);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)), [weekStart]);
  const weekEnd = weekDays[6];
  const weekLabel = `${weekStart.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} – ${weekEnd.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}`;
  const shiftsByDay = useMemo(() => {
    const groups = new Map<string, Shift[]>();
    for (const shift of data.shifts) {
      const key = keyFromIso(shift.starts_at);
      groups.set(key, [...(groups.get(key) ?? []), shift]);
    }
    for (const shifts of groups.values()) shifts.sort((a, b) => a.starts_at.localeCompare(b.starts_at));
    return groups;
  }, [data.shifts]);
  const selectedShifts = shiftsByDay.get(selectedDay) ?? [];
  const entryByShift = useMemo(() => new Map(entries.map((entry) => [entry.shift_id, entry])), [entries]);

  function changeWeek(offset: number) {
    const next = addDays(weekStart, offset * 7);
    setWeekStart(next);
    setSelectedDay(dateKey(next));
  }
  function selectAdjacentDay(offset: number) {
    const next = addDays(parseDateKey(selectedDay), offset);
    setSelectedDay(dateKey(next));
    if (next < weekStart || next > weekEnd) setWeekStart(mondayOf(next));
  }
  function openShift(shift: Shift) {
    const entry = entryByShift.get(shift.id);
    setSelectedShift(shift);
    setValues({
      start: toLocalInput(entry?.actual_starts_at ?? shift.starts_at),
      end: toLocalInput(entry?.actual_ends_at ?? shift.ends_at),
      note: entry?.employee_note ?? "",
    });
    setMessage("");
  }

  async function submitTimeEntry() {
    if (!selectedShift) return;
    const entry = entryByShift.get(selectedShift.id);
    if (!values.start || !values.end || new Date(values.end) <= new Date(values.start)) {
      setMessage("L'heure de fin doit être postérieure à l'heure de début.");
      return;
    }
    if (!isQuarterHour(values.start) || !isQuarterHour(values.end)) {
      setMessage("Les horaires doivent être définis par tranches de 15 minutes (00, 15, 30 ou 45).");
      return;
    }
    setBusy(selectedShift.id);
    setMessage("");
    try {
      const response = await fetch("/api/staff/time-entries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shift_id: selectedShift.id, actual_starts_at: fromLocalInput(values.start), actual_ends_at: fromLocalInput(values.end), employee_note: values.note }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Envoi impossible.");
      setSelectedShift(null);
      setMessage(entry?.status === "rejected" ? "Déclaration corrigée et renvoyée à l'administration." : "Déclaration envoyée à l'administration.");
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Erreur lors de l'envoi."); }
    finally { setBusy(null); }
  }

  async function requestSlot(slotId: string) {
    setBusy(slotId); setMessage("");
    try {
      const response = await fetch("/api/staff/portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slot_id: slotId }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || `Erreur serveur (${response.status}).`);
      setMessage("Demande envoyée. Elle sera soumise à validation.");
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "La demande a échoué."); }
    finally { setBusy(null); }
  }

  const requestedIds = new Set(data.requests.map((item) => item.slot_id));
  const renderShift = (shift: Shift, mobile = false) => {
    if (shift.kind === "extra") {
      const pending = shift.extra_status === "pending";
      return <article key={shift.id} className={`w-full rounded-lg border p-2 text-left ${pending ? "border-amber-300 bg-amber-50" : "border-sky-200 bg-sky-50"} ${mobile ? "rounded-xl p-4" : ""}`}>
        <div className="flex flex-wrap items-center justify-between gap-1"><span className={`text-xs font-bold tabular-nums ${pending ? "text-amber-950" : "text-sky-950"}`}>{formatRange(shift.starts_at, shift.ends_at)}</span><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${pending ? "bg-amber-200 text-amber-950" : "bg-sky-200 text-sky-950"}`}>{pending ? "Extra · en attente" : "Extra · accepté"}</span></div>
        {shift.notes && <p className="mt-1 break-words text-[11px] leading-snug text-stone-600">{shift.notes}</p>}
      </article>;
    }
    const entry = entryByShift.get(shift.id);
    const isPast = new Date(shift.ends_at).getTime() <= Date.now();
    const label = entry ? statusLabel[entry.status] : isPast ? "Déclarer mes heures" : "À venir";
    return <button type="button" key={shift.id} onClick={() => isPast && openShift(shift)} disabled={!isPast}
      className={`w-full rounded-lg border p-2 text-left transition ${entry?.status === "approved" ? "border-emerald-200 bg-emerald-100/70" : entry?.status === "pending" ? "border-amber-200 bg-amber-50" : entry?.status === "rejected" ? "border-rose-200 bg-rose-50" : "border-emerald-100 bg-emerald-100/70"} ${isPast ? "cursor-pointer hover:border-emerald-500 hover:shadow-sm" : "cursor-default opacity-80"} ${mobile ? "rounded-xl p-4" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-xs font-bold tabular-nums text-emerald-950">{formatRange(shift.starts_at, shift.ends_at)}</span>
        {entry && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusStyle[entry.status] ?? "bg-stone-100 text-stone-700"}`}>{label}</span>}
        {!entry && isPast && <span className="text-[11px] font-semibold text-emerald-800">Déclarer mes heures →</span>}
      </div>
      {shift.notes && <p className="mt-1 break-words text-[11px] leading-snug text-stone-600">{shift.notes}</p>}
      {entry?.status === "rejected" && entry.admin_note && <p className="mt-1 text-[11px] text-rose-800">À corriger : {entry.admin_note}</p>}
      {entry?.status === "approved" && <p className="mt-1 text-[11px] text-emerald-800">Heures réelles : {formatRange(entry.actual_starts_at, entry.actual_ends_at)}</p>}
      {isPast && <p className="mt-1 text-[11px] text-stone-500">{entry?.status === "pending" ? "Déclaration en cours de validation" : entry?.status === "approved" ? "Déclaration validée" : entry?.status === "rejected" ? "Cliquer pour corriger":""}</p>}
    </button>;
  };

  return (
    <div className="mt-8 grid gap-6 lg:grid-cols-[1.4fr_1fr]">
      <section className="min-w-0 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="text-xl font-semibold text-stone-900">Mon planning</h2><p className="mt-1 text-sm text-stone-500">Clique sur un service terminé pour déclarer tes heures réelles.</p></div>
          <button onClick={() => void refresh()} className="rounded-full border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50">Actualiser</button>
        </div>
        <div className="mt-5 flex items-center justify-between gap-2">
          <button onClick={() => changeWeek(-1)} aria-label="Semaine précédente" className="rounded-full border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50">←</button>
          <p className="text-sm font-semibold capitalize text-stone-700">{weekLabel}</p>
          <button onClick={() => changeWeek(1)} aria-label="Semaine suivante" className="rounded-full border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50">→</button>
        </div>
        {loading ? <p className="py-10 text-sm text-stone-500">Chargement…</p> : data.shifts.length === 0 ? <p className="py-10 text-sm text-stone-500">Aucun horaire publié pour le moment.</p> : <>
          <div className="mt-4 hidden grid-cols-7 gap-2 md:grid">
            {weekDays.map((day) => {
              const key = dateKey(day);
              const dayShifts = shiftsByDay.get(key) ?? [];
              const isToday = key === dateKey(new Date());
              return <div key={key} className={`min-h-44 rounded-xl border p-2 ${isToday ? "border-emerald-300 bg-emerald-50/40" : "border-stone-200 bg-stone-50/50"}`}>
                <div className="mb-3 border-b border-stone-200 pb-2 text-center"><p className="text-xs capitalize text-stone-500">{shortDateFormat.format(day)}</p>{isToday && <span className="text-[10px] font-semibold uppercase tracking-wide text-emerald-800">Aujourd'hui</span>}</div>
                {dayShifts.length === 0 ? <p className="py-2 text-center text-xs text-stone-400">—</p> : <div className="space-y-2">{dayShifts.map((shift) => renderShift(shift))}</div>}
              </div>;
            })}
          </div>
          <div className="mt-4 md:hidden">
            <div className="mb-3 flex items-center justify-between rounded-xl bg-stone-100 p-2">
              <button onClick={() => selectAdjacentDay(-1)} aria-label="Jour précédent" className="rounded-lg px-3 py-2 text-sm hover:bg-white">←</button>
              <div className="text-center"><p className="text-sm font-semibold capitalize text-stone-800">{dateFormat.format(parseDateKey(selectedDay))}</p><button onClick={() => { const today = new Date(); setWeekStart(mondayOf(today)); setSelectedDay(dateKey(today)); }} className="mt-0.5 text-xs font-medium text-emerald-800">Revenir à aujourd'hui</button></div>
              <button onClick={() => selectAdjacentDay(1)} aria-label="Jour suivant" className="rounded-lg px-3 py-2 text-sm hover:bg-white">→</button>
            </div>
            {selectedShifts.length === 0 ? <p className="rounded-xl border border-dashed border-stone-300 px-4 py-8 text-center text-sm text-stone-500">Aucun horaire ce jour-là.</p> : <div className="space-y-3">{selectedShifts.map((shift) => renderShift(shift, true))}</div>}
          </div>
        </>}
      </section>

      <div className="space-y-6">
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-xl font-semibold text-stone-900">Créneaux supplémentaires</h2>
          <p className="mt-1 text-sm text-stone-500">Tu peux demander à prendre un service extra en plus :</p>
          {loading ? <p className="py-6 text-sm text-stone-500">Chargement…</p> : data.slots.length === 0 ? <p className="py-6 text-sm text-stone-500">Aucun créneau supplémentaire ouvert actuellement.</p> : <div className="mt-4 space-y-3">{data.slots.map((slot) => <article key={slot.id} className="rounded-xl border border-stone-200 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2"><p className="font-semibold capitalize text-stone-900">{dateFormat.format(new Date(slot.starts_at))}</p>{slot.department && <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">{slot.department === "cuisine" ? "Cuisine" : "Salle"}</span>}</div><p className="mt-1 text-sm text-stone-600">{formatRange(slot.starts_at, slot.ends_at)}</p>
            {slot.description && <p className="mt-1 text-sm text-stone-500">{slot.description}</p>}
            <button disabled={requestedIds.has(slot.id) || busy === slot.id} onClick={() => void requestSlot(slot.id)} className="mt-3 rounded-full bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:bg-stone-300">{requestedIds.has(slot.id) ? "Demande déjà envoyée" : busy === slot.id ? "Envoi…" : "Demander ce créneau"}</button>
          </article>)}</div>}
        </section>
        <section className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-xl font-semibold text-stone-900">Mes demandes</h2>
          {data.requests.length === 0 ? <p className="mt-3 text-sm text-stone-500">Tu n'as pas encore envoyé de demande.</p> : <div className="mt-4 space-y-3">{data.requests.map((item) => {
            const slot = item.slot;
            return <div key={item.id} className="rounded-xl bg-stone-50 p-3 text-sm"><div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium capitalize text-stone-800">{slot ? `${dateFormat.format(new Date(slot.starts_at))} · ${formatRange(slot.starts_at, slot.ends_at)}` : "Créneau demandé"}</span><span className={`rounded-full px-2 py-1 text-xs font-semibold ${item.status === "approved" ? "bg-sky-100 text-sky-900" : item.status === "pending" ? "bg-amber-100 text-amber-900" : "bg-rose-100 text-rose-900"}`}>{statusLabel[item.status] ?? item.status}</span></div>{slot?.department && <p className="mt-1 text-xs text-stone-500">{slot.department === "cuisine" ? "Cuisine" : "Salle"}</p>}{item.admin_note && <p className="mt-1 text-stone-500">{item.admin_note}</p>}</div>;
          })}</div>}
        </section>
      </div>
      {message && <p role="status" className="lg:col-span-2 rounded-xl bg-stone-100 p-3 text-sm text-stone-700">{message}</p>}

      {selectedShift && (() => {
        const entry = entryByShift.get(selectedShift.id);
        const locked = entry?.status === "pending" || entry?.status === "approved";
        return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedShift(null); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="time-entry-title" className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl sm:p-6">
            <div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">Déclaration des heures</p><h2 id="time-entry-title" className="mt-1 text-xl font-semibold text-stone-900">{dateFormat.format(new Date(selectedShift.starts_at))}</h2><p className="mt-1 text-sm text-stone-500">Prévu : {formatRange(selectedShift.starts_at, selectedShift.ends_at)}</p></div><button onClick={() => setSelectedShift(null)} aria-label="Fermer" className="rounded-full px-3 py-1 text-xl text-stone-500 hover:bg-stone-100">×</button></div>
            {entry && <p className={`mt-4 rounded-lg px-3 py-2 text-xs font-medium ${statusStyle[entry.status] ?? "bg-stone-100 text-stone-700"}`}>{statusLabel[entry.status]}{entry.status === "pending" ? " — en attente de validation" : ""}</p>}
            {entry?.status === "approved" ? <div className="mt-4 rounded-xl bg-emerald-50 p-4"><p className="text-xs text-emerald-800">Horaires réels validés</p><p className="mt-1 text-lg font-semibold text-emerald-950">{formatRange(entry.actual_starts_at, entry.actual_ends_at)}</p></div> : <>
              <p className="mt-3 text-xs text-stone-500">Choisis l'heure puis les minutes (par créneau de 15 minutes).</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <fieldset className="min-w-0">
                  <legend className="text-sm font-medium text-stone-700">Début réel</legend>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <label className="min-w-0 text-xs text-stone-500">Heures
                      <select aria-label="Heure de début réelle" value={values.start.slice(11, 13)} disabled={locked} onChange={(event) => setValues((current) => ({ ...current, start: withTimePart(current.start, "hour", event.target.value) }))} className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2 py-3 text-sm text-stone-900 disabled:bg-stone-100">
                        {hours.map((hour) => <option key={hour} value={hour}>{hour} h</option>)}
                      </select>
                    </label>
                    <label className="min-w-0 text-xs text-stone-500">Minutes
                      <select aria-label="Minutes de début réelle" value={values.start.slice(14, 16)} disabled={locked} onChange={(event) => setValues((current) => ({ ...current, start: withTimePart(current.start, "minute", event.target.value) }))} className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2 py-3 text-sm text-stone-900 disabled:bg-stone-100">
                        {quarterMinutes.map((minute) => <option key={minute} value={minute}>{minute}</option>)}
                      </select>
                    </label>
                  </div>
                </fieldset>
                <fieldset className="min-w-0">
                  <legend className="text-sm font-medium text-stone-700">Fin réelle</legend>
                  <div className="mt-1 grid grid-cols-2 gap-2">
                    <label className="min-w-0 text-xs text-stone-500">Heures
                      <select aria-label="Heure de fin réelle" value={values.end.slice(11, 13)} disabled={locked} onChange={(event) => setValues((current) => ({ ...current, end: withTimePart(current.end, "hour", event.target.value) }))} className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2 py-3 text-sm text-stone-900 disabled:bg-stone-100">
                        {hours.map((hour) => <option key={hour} value={hour}>{hour} h</option>)}
                      </select>
                    </label>
                    <label className="min-w-0 text-xs text-stone-500">Minutes
                      <select aria-label="Minutes de fin réelle" value={values.end.slice(14, 16)} disabled={locked} onChange={(event) => setValues((current) => ({ ...current, end: withTimePart(current.end, "minute", event.target.value) }))} className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2 py-3 text-sm text-stone-900 disabled:bg-stone-100">
                        {quarterMinutes.map((minute) => <option key={minute} value={minute}>{minute}</option>)}
                      </select>
                    </label>
                  </div>
                </fieldset>
              </div>
              <label className="mt-3 block text-sm font-medium text-stone-700">Commentaire <span className="font-normal text-stone-400">(facultatif)</span><textarea rows={3} value={values.note} disabled={locked} onChange={(event) => setValues((current) => ({ ...current, note: event.target.value }))} placeholder="Précision sur tes horaires…" className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 disabled:bg-stone-100" /></label>
              {entry?.admin_note && <p className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">Retour de l'administration : {entry.admin_note}</p>}
            </>}
            {entry?.status === "pending" && <p className="mt-4 text-sm text-amber-800">Ta déclaration est en cours de validation. Tu ne peux plus la modifier pour le moment.</p>}
            {entry?.status === "approved" && <p className="mt-3 text-sm text-emerald-800">Ces heures ont été validées. Pour une correction, contacte un administrateur.</p>}
            <div className="mt-5 flex justify-end gap-2"><button onClick={() => setSelectedShift(null)} className="rounded-full border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50">Fermer</button>{!locked && <button disabled={busy === selectedShift.id} onClick={() => void submitTimeEntry()} className="rounded-full bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy === selectedShift.id ? "Envoi…" : entry?.status === "rejected" ? "Renvoyer" : "Envoyer pour validation"}</button>}</div>
          </section>
        </div>;
      })()}
    </div>
  );
}
