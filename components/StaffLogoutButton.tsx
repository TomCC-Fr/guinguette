"use client";

import { useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";

/** Bouton temporaire pour basculer rapidement entre les comptes pendant le développement. */
export default function StaffLogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);
    const supabase = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { error } = await supabase.auth.signOut();
    if (error) {
      setLoading(false);
      window.alert("La déconnexion a échoué. Réessaie.");
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      className="fixed right-4 top-4 z-[100] rounded-full border border-stone-300 bg-white/95 px-4 py-2 text-sm font-semibold text-stone-700 shadow-md backdrop-blur transition hover:bg-stone-100 disabled:opacity-60 sm:right-6 sm:top-6"
      title="Se déconnecter pour changer de compte"
    >
      {loading ? "Déconnexion…" : "↪ Se déconnecter"}
    </button>
  );
}
