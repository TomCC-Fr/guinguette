"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Employee = {
  id: string;
  user_id: string | null;
  first_name: string;
  last_name: string;
  email: string | null;
  is_active: boolean;
  department: "cuisine" | "salle";
  created_at: string;
};

export default function EmployeeManager({ initialEmployees }: { initialEmployees: Employee[] }) {
  const router = useRouter();
  const [employees, setEmployees] = useState(initialEmployees);
  const [form, setForm] = useState({ first_name: "", last_name: "", email: "", department: "salle" as "cuisine" | "salle" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function createEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/staff-employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setMessage({ type: "error", text: result.error ?? "Création impossible." });
      return;
    }
    setEmployees((current) => [...current, result.employee].sort((a, b) => a.last_name.localeCompare(b.last_name, "fr")));
    setForm({ first_name: "", last_name: "", email: "", department: "salle" });
    setMessage({ type: "success", text: `Invitation envoyée à ${result.employee.email}.` });
    router.refresh();
  }

  async function changeDepartment(employee: Employee, department: "cuisine" | "salle") {
    const response = await fetch("/api/admin/staff-employees", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: employee.id, department }) });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) { setMessage({ type: "error", text: result.error ?? "Modification impossible." }); return; }
    setEmployees((current) => current.map((item) => item.id === employee.id ? result.employee : item));
    setMessage({ type: "success", text: `Service de ${employee.first_name} modifié.` });
    router.refresh();
  }

  async function toggleEmployee(employee: Employee) {
    const action = employee.is_active ? "désactiver" : "réactiver";
    if (!window.confirm(`Voulez-vous ${action} ${employee.first_name} ${employee.last_name} ?`)) return;
    setBusy(true);
    setMessage(null);
    const response = await fetch("/api/admin/staff-employees", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: employee.id, is_active: !employee.is_active }),
    });
    const result = await response.json().catch(() => ({}));
    setBusy(false);
    if (!response.ok) {
      setMessage({ type: "error", text: result.error ?? "Modification impossible." });
      return;
    }
    setEmployees((current) => current.map((item) => item.id === employee.id ? result.employee : item));
    setMessage({ type: "success", text: `${employee.first_name} ${employee.last_name} ${employee.is_active ? "désactivé" : "réactivé"}.` });
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <form onSubmit={createEmployee} className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold text-stone-900">Ajouter un salarié</h2>
        <p className="mt-1 text-sm text-stone-500">Un compte individuel sera créé et un e-mail d'invitation sera envoyé pour définir son mot de passe.</p>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="text-sm font-medium text-stone-700">Prénom<input required maxLength={80} value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
          <label className="text-sm font-medium text-stone-700">Nom<input required maxLength={80} value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
          <label className="text-sm font-medium text-stone-700">E-mail<input required type="email" maxLength={254} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" /></label>
          <label className="text-sm font-medium text-stone-700">Service<select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value as "cuisine" | "salle" })} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal"><option value="salle">Salle</option><option value="cuisine">Cuisine</option></select></label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button disabled={busy} className="rounded-full bg-emerald-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-900 disabled:opacity-50">{busy ? "Traitement…" : "Créer et envoyer l'invitation"}</button>
          {message && <p role="status" className={`text-sm ${message.type === "error" ? "text-red-700" : "text-emerald-800"}`}>{message.text}</p>}
        </div>
      </form>

      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-4"><h2 className="font-semibold text-stone-900">Salariés</h2><span className="text-sm text-stone-500">{employees.filter((employee) => employee.is_active).length} actif(s)</span></div>
        {employees.length === 0 ? <p className="p-8 text-center text-sm text-stone-500">Aucun salarié enregistré.</p> : (
          <div className="divide-y divide-stone-100">
            {employees.map((employee) => (
              <div key={employee.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-medium text-stone-900">{employee.first_name} {employee.last_name}</p><span className={`rounded-full px-2 py-0.5 text-xs ${employee.is_active ? "bg-emerald-50 text-emerald-800" : "bg-stone-100 text-stone-500"}`}>{employee.is_active ? "Actif" : "Inactif"}</span></div>
                  <p className="mt-0.5 truncate text-sm text-stone-500">{employee.email ?? "E-mail non renseigné"}</p>
                  <p className="mt-0.5 text-xs text-stone-400">{employee.user_id ? "Compte individuel associé" : "Aucun compte associé"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2"><select aria-label={`Service de ${employee.first_name}`} value={employee.department} onChange={(event) => void changeDepartment(employee, event.target.value as "cuisine" | "salle")} className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"><option value="salle">Salle</option><option value="cuisine">Cuisine</option></select><button disabled={busy || !employee.user_id} onClick={() => toggleEmployee(employee)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-40">{employee.is_active ? "Désactiver" : "Réactiver"}</button></div>
              </div>
            ))}
          </div>
        )}
      </section>
      <p className="text-xs leading-relaxed text-stone-400">La désactivation retire l'accès à l'espace salarié sans supprimer son historique de planning ou ses heures.</p>
    </div>
  );
}
