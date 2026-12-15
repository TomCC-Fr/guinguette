import { createServerClient } from "@/lib/supabase-server";
import { redirect } from "next/navigation";
import Link from "next/link";
import AddReservationForm from "./AddReservationForm";
import EditableRow from "./EditableRow";
import CapacityBlock from "./CapacityBlock";
import DatePickerAuto from "./DatePickerAuto";
import { getStaffRole } from "@/lib/staff-auth";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

// Date du jour à l'heure de Paris (le serveur Vercel tourne en UTC)
function parisToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
}
function shiftDay(date: string, days: number) {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

type Reservation = {
  id: string; nom: string; email: string | null; telephone: string | null; date: string;
  service: "MIDI" | "SOIR"; heure: string; personnes: number; commentaire: string | null;
  cancelled: boolean | null; processed: boolean | null;
};

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; service?: string }>;
}) {
  const supabase = await createServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session || (await getStaffRole()) !== "admin") redirect("/login");

  const params = await searchParams;
  const today = parisToday();
  const selectedDate = /^\d{4}-\d{2}-\d{2}$/.test(params?.date ?? "") ? params!.date! : today;
  const selectedService = params?.service === "MIDI" || params?.service === "SOIR" ? params.service : "";
  const dayOfWeek = new Date(`${selectedDate}T12:00:00Z`).getUTCDay();

  const [{ data, error }, { data: capacities }] = await Promise.all([
    supabase.from("reservations").select("*").eq("date", selectedDate)
      .order("heure", { ascending: true }),
    // Table protégée : lue avec le client serveur, après la vérification admin ci-dessus
    supabaseAdmin.from("capacity_rules").select("service, max_capacity").eq("day_of_week", dayOfWeek),
  ]);
  if (error) console.error("Erreur Supabase:", error);

  const all = (data ?? []) as Reservation[];
  const active = all.filter((r) => !r.cancelled);
  const capacityOf = (service: string) => capacities?.find((c) => c.service === service)?.max_capacity as number | undefined;

  const stats = (["MIDI", "SOIR"] as const).map((service) => {
    const list = active.filter((r) => r.service === service);
    return {
      service,
      label: service === "MIDI" ? "Midi" : "Soir",
      icon: service === "MIDI" ? "🌞" : "🌙",
      covers: list.reduce((sum, r) => sum + Number(r.personnes), 0),
      count: list.length,
      arrived: list.filter((r) => r.processed).reduce((sum, r) => sum + Number(r.personnes), 0),
      capacity: capacityOf(service),
    };
  });

  const shown = selectedService ? all.filter((r) => r.service === selectedService) : all;
  const groups = (["MIDI", "SOIR"] as const)
    .filter((service) => !selectedService || service === selectedService)
    .map((service) => ({ service, items: shown.filter((r) => r.service === service) }));

  const dateLabel = new Date(`${selectedDate}T12:00:00Z`).toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
  const link = (date: string, service = selectedService) => `/admin?date=${date}${service ? `&service=${service}` : ""}`;

  return (
    <main className="min-h-screen bg-[#f8f7f3] px-3 py-8 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">

        {/* ── EN-TÊTE + NAVIGATION PAR JOUR ── */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-800">Administration · Clients</p>
            <h1 className="mt-2 text-3xl font-semibold text-stone-900">Réservations</h1>
          </div>
          <a href={`/api/admin/print/pdf?date=${selectedDate}&service=${selectedService}`} target="_blank"
            className="rounded-full border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50">
            🖨 Imprimer la liste
          </a>
        </div>

        <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Link href={link(shiftDay(selectedDate, -1))} aria-label="Jour précédent" className="rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50">‹</Link>
              <Link href={link(today)} className={`rounded-lg border px-3 py-2 text-sm ${selectedDate === today ? "border-emerald-800 bg-emerald-800 text-white" : "border-stone-300 hover:bg-stone-50"}`}>Aujourd&apos;hui</Link>
              <Link href={link(shiftDay(selectedDate, 1))} aria-label="Jour suivant" className="rounded-lg border border-stone-300 px-3 py-2 text-sm hover:bg-stone-50">›</Link>
              <DatePickerAuto value={selectedDate} service={selectedService} />
            </div>
            <div className="flex rounded-full border border-stone-300 p-1 text-sm">
              {[{ v: "", l: "Tous" }, { v: "MIDI", l: "🌞 Midi" }, { v: "SOIR", l: "🌙 Soir" }].map((s) => (
                <Link key={s.v} href={link(selectedDate, s.v)}
                  className={`rounded-full px-4 py-1.5 ${selectedService === s.v ? "bg-stone-900 text-white" : "text-stone-600 hover:bg-stone-100"}`}>
                  {s.l}
                </Link>
              ))}
            </div>
          </div>
          <h2 className="mt-4 text-xl font-semibold capitalize text-stone-900">{dateLabel}</h2>

          {/* ── CHIFFRES DU JOUR ── */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {stats.map((s) => {
              const ratio = s.capacity ? Math.min(1, s.covers / s.capacity) : 0;
              return (
                <div key={s.service} className="rounded-xl border border-stone-200 bg-stone-50/60 p-4">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-stone-600">{s.icon} {s.label}</p>
                    <p className="text-xs text-stone-500">{s.count} réservation{s.count > 1 ? "s" : ""}{s.arrived ? ` · ${s.arrived} pointé${s.arrived > 1 ? "s" : ""}` : ""}</p>
                  </div>
                  <p className="mt-1 text-3xl font-semibold tabular-nums text-stone-900">
                    {s.covers}<span className="text-base font-normal text-stone-500"> couvert{s.covers > 1 ? "s" : ""}{s.capacity ? ` / ${s.capacity}` : ""}</span>
                  </p>
                  {s.capacity ? (
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-200">
                      <div className={`h-full rounded-full ${ratio >= 1 ? "bg-red-600" : ratio >= 0.8 ? "bg-amber-500" : "bg-emerald-700"}`} style={{ width: `${ratio * 100}%` }} />
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        <AddReservationForm defaultDate={selectedDate} />

        {/* ── LISTE ── */}
        {groups.map(({ service, items }) => (
          <section key={service} className="space-y-3">
            <h3 className="px-1 text-sm font-semibold uppercase tracking-widest text-stone-500">
              {service === "MIDI" ? "🌞 Service du midi" : "🌙 Service du soir"}
            </h3>
            {items.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-stone-300 bg-white/60 px-4 py-6 text-center text-sm text-stone-500">Aucune réservation.</p>
            ) : (
              <div className="space-y-2">
                {items.map((r) => <EditableRow key={r.id} reservation={r} />)}
              </div>
            )}
          </section>
        ))}

        <CapacityBlock />
      </div>
    </main>
  );
}
