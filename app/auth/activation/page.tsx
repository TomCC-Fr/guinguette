"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

export default function ActivationPage() {
  const router = useRouter();
  const supabase = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function activate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (password.length < 8) { setError("Le mot de passe doit contenir au moins 8 caractères."); return; }
    if (password !== confirmation) { setError("Les deux mots de passe ne correspondent pas."); return; }
    setBusy(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) { setError(updateError.message); return; }
    router.replace("/planning_equipe");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-stone-50 px-5 py-10">
      <form onSubmit={activate} className="w-full max-w-md space-y-5 rounded-2xl bg-white p-7 shadow-sm">
        <div><p className="text-xs font-semibold uppercase tracking-widest text-emerald-800">Espace équipe</p><h1 className="mt-2 text-2xl font-semibold text-stone-900">Créer mon mot de passe</h1><p className="mt-2 text-sm text-stone-500">Choisis un mot de passe personnel pour accéder à ton planning.</p></div>
        <label className="block text-sm font-medium text-stone-700">Mot de passe<input type="password" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-3" /></label>
        <label className="block text-sm font-medium text-stone-700">Confirmer le mot de passe<input type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-3" /></label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Enregistrement…" : "Valider mon mot de passe"}</button>
      </form>
    </main>
  );
}
