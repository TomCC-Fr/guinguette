"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

// Case de pointage : coche une réservation (ex. clients arrivés / réservation traitée)
export default function ProcessButton({ id, processed, cancelled }: { id: string; processed: boolean; cancelled: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (cancelled || busy) return;
    setBusy(true);
    await fetch("/api/admin/toggle", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, processed: !processed }),
    });
    router.refresh();
    setBusy(false);
  }

  return (
    <button
      onClick={toggle}
      disabled={cancelled || busy}
      aria-pressed={processed}
      title={processed ? "Retirer le pointage" : "Pointer cette réservation"}
      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 text-base font-bold transition ${
        cancelled ? "cursor-not-allowed border-stone-200 bg-stone-100" :
        processed ? "border-emerald-700 bg-emerald-700 text-white" : "border-stone-300 bg-white text-transparent hover:border-emerald-600"
      } ${busy ? "opacity-50" : ""}`}
    >
      ✓
    </button>
  );
}
