"use client";

import { useRouter } from "next/navigation";

// Sélecteur de date qui charge la journée dès qu'on choisit une date (pas de bouton « Filtrer »)
export default function DatePickerAuto({ value, service }: { value: string; service: string }) {
  const router = useRouter();
  return (
    <input
      type="date"
      aria-label="Choisir une date"
      value={value}
      onChange={(e) => {
        if (e.target.value) router.push(`/admin?date=${e.target.value}${service ? `&service=${service}` : ""}`);
      }}
      className="rounded-lg border border-stone-300 px-3 py-2 text-sm"
    />
  );
}
