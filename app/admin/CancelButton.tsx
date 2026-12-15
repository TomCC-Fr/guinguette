"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function CancelButton({ id, cancelled, name }: { id: string; cancelled: boolean; name?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    const question = cancelled
      ? `Réactiver la réservation de ${name ?? "ce client"} ?`
      : `Annuler la réservation de ${name ?? "ce client"} ? (aucun e-mail n'est envoyé au client)`;
    if (!window.confirm(question)) return;
    setBusy(true);
    await fetch("/api/admin/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, cancelled: !cancelled }),
    });
    router.refresh();
    setBusy(false);
  }

  return (
    <button
      onClick={toggle}
      disabled={busy}
      className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition disabled:opacity-50 ${
        cancelled ? "border-emerald-700 bg-white text-emerald-800 hover:bg-emerald-50" : "border-red-200 bg-white text-red-700 hover:bg-red-50"
      }`}
    >
      {cancelled ? "Réactiver" : "Annuler"}
    </button>
  );
}
