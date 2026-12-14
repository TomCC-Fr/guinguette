"use client";

import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setErrorMessage("");

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data.user) {
      setErrorMessage("Identifiants incorrects.");
      setLoading(false);
      return;
    }

    // Le rôle vient du profil en base, jamais d'une valeur fournie par le navigateur.
    const { data: profile, error: profileError } = await supabase
      .from("user_profiles")
      .select("role")
      .eq("user_id", data.user.id)
      .maybeSingle();

    if (profileError || !profile) {
      await supabase.auth.signOut();
      setErrorMessage("Aucun rôle n'est associé à ce compte. Contacte un administrateur.");
      setLoading(false);
      return;
    }

    router.replace(profile.role === "admin" ? "/admin" : "/planning_equipe");
    router.refresh();
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-stone-50 px-6">
      <form onSubmit={handleLogin} className="w-full max-w-md space-y-6 rounded-2xl bg-white p-8 shadow-md">
        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-semibold">Connexion</h1>
          <p className="text-sm text-stone-500">Espace administrateur et équipe</p>
        </div>
        {errorMessage && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{errorMessage}</p>}
        <div>
          <label htmlFor="email" className="mb-1 block text-sm text-stone-600">Adresse e-mail</label>
          <input id="email" type="email" required autoComplete="username" className="w-full rounded-lg border p-3" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block text-sm text-stone-600">Mot de passe</label>
          <input id="password" type="password" required autoComplete="current-password" className="w-full rounded-lg border p-3" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button disabled={loading} className="w-full rounded-lg bg-stone-800 py-3 text-white transition hover:bg-stone-700 disabled:opacity-50">
          {loading ? "Connexion..." : "Se connecter"}
        </button>
      </form>
    </main>
  );
}
