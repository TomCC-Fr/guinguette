import { redirect } from "next/navigation";
import { getStaffRole } from "@/lib/staff-auth";
import ExtraSlotsManager from "./ExtraSlotsManager";

export const dynamic = "force-dynamic";
export default async function AdminExtraSlotsPage() {
  if (await getStaffRole() !== "admin") redirect("/login");
  return <main className="min-h-screen bg-[#f8f7f3] px-4 py-8 sm:px-6"><div className="mx-auto max-w-5xl">
    <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-800">Administration · Équipe</p>
    <h1 className="mt-2 text-3xl font-semibold text-stone-900">Créneaux supplémentaires</h1>
    <p className="mt-1 text-sm text-stone-500">Publie des services que les salariés peuvent demander.</p>
    <ExtraSlotsManager />
  </div></main>;
}
