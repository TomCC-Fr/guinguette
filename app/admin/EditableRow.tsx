"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import ProcessButton from "./ProcessButton";
import CancelButton from "./CancelButton";

type Reservation = {
  id: string; nom: string; email: string | null; telephone: string | null;
  heure: string; personnes: number; commentaire: string | null;
  cancelled: boolean | null; processed: boolean | null;
};

const input = "w-full rounded-lg border border-stone-300 px-3 py-2 text-sm";

// Une réservation sous forme de carte (lisible sur téléphone comme sur ordinateur)
export default function EditableRow({ reservation }: { reservation: Reservation }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [form, setForm] = useState({
    nom: reservation.nom,
    heure: (reservation.heure ?? "").slice(0, 5),
    personnes: reservation.personnes,
    telephone: reservation.telephone ?? "",
    email: reservation.email ?? "",
    commentaire: reservation.commentaire ?? "",
  });

  const cancelled = Boolean(reservation.cancelled);
  const processed = Boolean(reservation.processed);

  async function save() {
    if (!form.nom.trim() || !form.heure || form.personnes < 1) {
      setFeedback({ ok: false, text: "Nom, heure et nombre de personnes sont obligatoires." });
      return;
    }
    setBusy(true); setFeedback(null);
    const res = await fetch("/api/admin/update", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: reservation.id, ...form }),
    });
    setBusy(false);
    if (!res.ok) { setFeedback({ ok: false, text: "Erreur lors de l'enregistrement." }); return; }
    setEditing(false);
    router.refresh();
  }

  async function resendEmail() {
    if (!window.confirm(`Renvoyer l'e-mail de confirmation à ${reservation.email} ?`)) return;
    setBusy(true); setFeedback(null);
    const res = await fetch("/api/admin/resend-email", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: reservation.id }),
    });
    const result = await res.json().catch(() => ({}));
    setBusy(false);
    setFeedback(res.ok ? { ok: true, text: "E-mail de confirmation renvoyé." } : { ok: false, text: result.error || "Erreur d'envoi." });
  }

  if (editing && !cancelled) {
    return (
      <article className="rounded-xl border-2 border-amber-300 bg-amber-50/60 p-4">
        <div className="grid gap-3 sm:grid-cols-[110px_1fr_110px]">
          <label className="text-xs font-medium text-stone-600">Heure
            <input type="time" step={900} value={form.heure} onChange={(e) => setForm({ ...form, heure: e.target.value })} className={`mt-1 ${input}`} />
          </label>
          <label className="text-xs font-medium text-stone-600">Nom
            <input value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} className={`mt-1 ${input}`} />
          </label>
          <label className="text-xs font-medium text-stone-600">Personnes
            <input type="number" min={1} value={form.personnes} onChange={(e) => setForm({ ...form, personnes: Number(e.target.value) })} className={`mt-1 ${input}`} />
          </label>
          <label className="text-xs font-medium text-stone-600 sm:col-span-1">Téléphone
            <input type="tel" value={form.telephone} onChange={(e) => setForm({ ...form, telephone: e.target.value })} className={`mt-1 ${input}`} />
          </label>
          <label className="text-xs font-medium text-stone-600 sm:col-span-2">E-mail
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={`mt-1 ${input}`} />
          </label>
          <label className="text-xs font-medium text-stone-600 sm:col-span-3">Commentaire
            <textarea rows={2} value={form.commentaire} onChange={(e) => setForm({ ...form, commentaire: e.target.value })} className={`mt-1 resize-none ${input}`} />
          </label>
        </div>
        <p className="mt-2 text-xs text-stone-500">Pour changer la date ou le service, annule cette réservation et crée-en une nouvelle.</p>
        {feedback && <p className={`mt-2 text-sm ${feedback.ok ? "text-emerald-800" : "text-red-700"}`}>{feedback.text}</p>}
        <div className="mt-3 flex gap-2">
          <button onClick={save} disabled={busy} className="rounded-full bg-emerald-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Enregistrement…" : "Enregistrer"}</button>
          <button onClick={() => { setEditing(false); setFeedback(null); }} className="rounded-full border border-stone-300 bg-white px-4 py-2 text-sm">Annuler</button>
        </div>
      </article>
    );
  }

  return (
    <article className={`rounded-xl border p-3 sm:p-4 transition ${cancelled ? "border-stone-200 bg-stone-100/70 opacity-60" : processed ? "border-emerald-200 bg-emerald-50" : "border-stone-200 bg-white shadow-sm"}`}>
      <div className="flex items-start gap-3">
        <ProcessButton id={reservation.id} processed={processed} cancelled={cancelled} />

        <div className="w-14 shrink-0 pt-0.5 text-lg font-semibold tabular-nums text-stone-900">{(reservation.heure ?? "").slice(0, 5)}</div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`font-semibold text-stone-900 ${cancelled ? "line-through" : ""}`}>{reservation.nom}</p>
            <span className="rounded-full bg-stone-900 px-2.5 py-0.5 text-xs font-semibold text-white">{reservation.personnes} pers.</span>
            {cancelled && <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">Annulée</span>}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-stone-500">
            {reservation.telephone ? <a href={`tel:${reservation.telephone.replace(/\s/g, "")}`} className="hover:text-emerald-800 hover:underline">📞 {reservation.telephone}</a> : <span>Pas de téléphone</span>}
            {reservation.email && <span className="truncate">✉️ {reservation.email}</span>}
          </div>
          {reservation.commentaire && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950 ring-1 ring-amber-200">💬 {reservation.commentaire}</p>
          )}
          {feedback && <p className={`mt-2 text-sm ${feedback.ok ? "text-emerald-800" : "text-red-700"}`}>{feedback.text}</p>}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:flex-row sm:items-center">
          {!cancelled && <button onClick={() => setEditing(true)} className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm hover:bg-stone-50">Modifier</button>}
          {!cancelled && reservation.email && <button onClick={resendEmail} disabled={busy} title="Renvoyer l'e-mail de confirmation" className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm hover:bg-stone-50 disabled:opacity-50">📧 Renvoyer</button>}
          <CancelButton id={reservation.id} cancelled={cancelled} name={reservation.nom} />
        </div>
      </div>
    </article>
  );
}
