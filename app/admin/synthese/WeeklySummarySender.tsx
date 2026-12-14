"use client";
import { useEffect, useMemo, useState } from "react";

type EmployeeSummary = {
  id: string; first_name: string; last_name: string; email: string | null;
  department: "cuisine" | "salle"; minutes: number; shifts_count: number;
};
function mondayOf(date: Date) {
  const result = new Date(date); result.setHours(12, 0, 0, 0);
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7));
  return `${result.getFullYear()}-${String(result.getMonth() + 1).padStart(2, "0")}-${String(result.getDate()).padStart(2, "0")}`;
}
function shiftDate(value: string, days: number) {
  const date = new Date(`${value}T12:00:00`); date.setDate(date.getDate() + days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function formatHours(minutes: number) {
  const hours = Math.floor(minutes / 60), remaining = minutes % 60;
  return remaining ? `${hours} h ${String(remaining).padStart(2, "0")}` : `${hours} h`;
}
export default function WeeklySummarySender() {
  const [week, setWeek] = useState(() => mondayOf(new Date()));
  const [busy, setBusy] = useState(false);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [message, setMessage] = useState("");
  const [previewError, setPreviewError] = useState("");
  const [employees, setEmployees] = useState<EmployeeSummary[]>([]);
  const end = useMemo(() => shiftDate(week, 6), [week]);

  useEffect(() => {
    let active = true;
    setLoadingPreview(true); setPreviewError("");
    fetch(`/api/admin/staff-weekly-summary?week_start=${week}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error ?? "Impossible de calculer le récapitulatif.");
        return result;
      })
      .then((result) => { if (active) setEmployees(result.employees ?? []); })
      .catch((error: Error) => { if (active) setPreviewError(error.message); })
      .finally(() => { if (active) setLoadingPreview(false); });
    return () => { active = false; };
  }, [week]);

  async function send() {
    if (loadingPreview || previewError) return;
    if (!window.confirm(`Envoyer à chaque salarié actif son planning de la semaine du ${week} au ${end} ?`)) return;
    setBusy(true); setMessage("");
    try {
      const response = await fetch("/api/admin/staff-weekly-summary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ week_start: week }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) { setMessage(result.error ?? "Envoi impossible."); return; }
      const lines = (result.results ?? []).map((item: {department:string;sent:number;failed:number;skipped:number}) => `${item.department === "cuisine" ? "Cuisine" : "Salle"} : ${item.sent} envoyé(s), ${item.failed} échec(s), ${item.skipped} sans e-mail`).join(" · ");
      setMessage(`Envoi terminé. ${lines}`);
    } catch { setMessage("Erreur réseau pendant l'envoi."); }
    finally { setBusy(false); }
  }

  const teams = [
    { id: "cuisine", label: "Cuisine" },
    { id: "salle", label: "Salle" },
  ] as const;
  return <div className="space-y-5">
    <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-stone-900">Envoyer le planning hebdomadaire à l'équipe</h2>
      <p className="mt-1 text-sm text-stone-500">Chaque salarié actif reçoit uniquement ses propres horaires.</p>
      <div className="mt-5 flex flex-wrap items-end gap-4">
        <label className="text-sm font-medium text-stone-700">Semaine du :<input type="date" value={week} onChange={(event) => setWeek(mondayOf(new Date(`${event.target.value}T12:00:00`)))} className="mt-1 block rounded-lg border border-stone-300 px-3 py-2.5" /></label>
        <p className="pb-2 text-sm text-stone-500">Du {week} au {end}</p>
        <button disabled={busy || loadingPreview || !!previewError || employees.length === 0} onClick={() => void send()} className="rounded-full bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Envoi en cours…" : "Envoyer les plannings"}</button>
      </div>
      {message && <p role="status" className="mt-4 rounded-lg bg-stone-50 p-3 text-sm text-stone-700">{message}</p>}
    </section>

    <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="text-xl font-semibold text-stone-900">Récapitulatif des heures prévues</h2><p className="mt-1 text-sm text-stone-500">Vérifie les volumes avant l'envoi. Les horaires publiés et les créneaux extra attribués sont comptabilisés.</p></div>
        <span className="rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-600">{employees.length} salarié(s) actif(s)</span>
      </div>
      {loadingPreview ? <p className="mt-5 text-sm text-stone-500">Calcul des heures…</p> : previewError ? <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">{previewError}</p> : <div className="mt-5 space-y-5">
        {teams.map((team) => {
          const members = employees.filter((employee) => employee.department === team.id);
          const total = members.reduce((sum, employee) => sum + employee.minutes, 0);
          return <div key={team.id}>
            <div className="mb-2 flex items-center justify-between border-b border-stone-200 pb-2"><h3 className="font-semibold text-stone-800">{team.label}</h3><span className="text-sm font-semibold text-stone-700">Total équipe : {formatHours(total)}</span></div>
            {members.length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-xs uppercase tracking-wide text-stone-500"><tr><th className="py-2 pr-3 font-medium">Salarié</th><th className="py-2 pr-3 font-medium">Services</th><th className="py-2 text-right font-medium">Heures prévues</th></tr></thead><tbody>{members.map((employee) => <tr key={employee.id} className="border-t border-stone-100"><td className="py-3 pr-3"><div className="font-medium text-stone-800">{employee.first_name} {employee.last_name}</div>{!employee.email && <span className="text-xs text-amber-700">E-mail manquant</span>}</td><td className="py-3 pr-3 text-stone-500">{employee.shifts_count}</td><td className="py-3 text-right font-semibold tabular-nums text-stone-900">{formatHours(employee.minutes)}</td></tr>)}</tbody></table></div> : <p className="py-3 text-sm text-stone-500">Aucun salarié actif dans cette équipe.</p>}
          </div>;
        })}
        <div className="flex justify-end border-t border-stone-200 pt-3 text-sm font-semibold text-stone-900">Total général : {formatHours(employees.reduce((sum, employee) => sum + employee.minutes, 0))}</div>
      </div>}
    </section>
  </div>;
}
