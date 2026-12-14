import Link from "next/link";
import StaffLogoutButton from "@/components/StaffLogoutButton";
import { getStaffRole } from "@/lib/staff-auth";
import { createServerClient } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

/** Navigation persistante et compteur de demandes à traiter sur toutes les pages admin. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const isAdmin = (await getStaffRole()) === "admin";
  let pending = 0;
  let pendingHours = 0;
  if (isAdmin) {
    const supabase = await createServerClient();
    const { count } = await supabase.from("staff_extra_requests").select("id", { count: "exact", head: true }).eq("status", "pending");
    pending = count ?? 0;
    const { count: hoursCount } = await supabase.from("staff_time_entries").select("id", { count: "exact", head: true }).eq("status", "pending");
    pendingHours = hoursCount ?? 0;
  }
  return <>
    {isAdmin && <div className="border-b border-stone-200 bg-white px-4 py-3 sm:px-6">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
        <nav aria-label="Navigation administration" className="flex flex-wrap items-center gap-2 text-sm">
          <Link href="/admin" className="rounded-full border border-stone-200 px-3 py-2 hover:bg-stone-50">Réservations</Link>
          <Link href="/admin/planning" className="rounded-full border border-stone-200 px-3 py-2 hover:bg-stone-50">Planning équipe</Link>
          <Link href="/admin/creneaux" className="relative rounded-full border border-stone-200 px-3 py-2 hover:bg-stone-50">Créneaux extra{pending > 0 && <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-semibold text-white">{pending}</span>}</Link>
          <Link href="/admin/equipe" className="rounded-full border border-stone-200 px-3 py-2 hover:bg-stone-50">Salariés</Link>
          <Link href="/admin/heures" className="relative rounded-full border border-stone-200 px-3 py-2 hover:bg-stone-50">Heures à valider{pendingHours > 0 && <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 py-0.5 text-xs font-semibold text-white">{pendingHours}</span>}</Link>
          <Link href="/admin/synthese" className="rounded-full border border-stone-200 px-3 py-2 hover:bg-stone-50">Synthèse e-mail</Link>
        </nav>
        <StaffLogoutButton />
      </div>
      {pending > 0 && <div className="mx-auto mt-3 max-w-7xl"><Link href="/admin/creneaux" className="block rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900"><strong>{pending} demande(s) de créneau supplémentaire</strong> en attente de validation. Voir les demandes →</Link></div>}
      {pendingHours > 0 && <div className="mx-auto mt-2 max-w-7xl"><Link href="/admin/heures" className="block rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900"><strong>{pendingHours} déclaration(s) d’heures</strong> en attente de validation. Traiter les heures →</Link></div>}
    </div>}
    {!isAdmin && <StaffLogoutButton />}
    {children}
  </>;
}
