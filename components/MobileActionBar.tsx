"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Phone, MapPin, CalendarCheck, UtensilsCrossed } from "lucide-react";
import { CONTACT } from "@/lib/contact";
import { FEATURES, isSeasonOpen } from "@/lib/features";

const STAFF_PREFIXES = ["/admin", "/planning_equipe", "/login", "/auth"];

export function isStaffPath(pathname: string | null) {
  return !!pathname && STAFF_PREFIXES.some((p) => pathname.startsWith(p));
}

// Barre fixée en bas de l'écran sur mobile : appeler, itinéraire, réserver.
export default function MobileActionBar() {
  const pathname = usePathname();
  const [open, setOpen] = useState(true);

  useEffect(() => {
    setOpen(isSeasonOpen());
  }, []);

  if (isStaffPath(pathname)) return null;

  const showReserve = FEATURES.RESERVATION && open && pathname !== "/reservation";

  const item =
    "flex-1 flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-body font-semibold tracking-wide active:scale-95 transition-transform";

  return (
    <>
      {/* Espace pour que la barre ne cache pas le bas de page */}
      <div className="h-16 md:hidden" aria-hidden="true" />

      <nav
        aria-label="Actions rapides"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 flex border-t backdrop-blur"
        style={{
          backgroundColor: "oklch(0.99 0.008 80 / 0.95)",
          borderColor: "oklch(0.90 0.01 80)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
      >
        <a href={CONTACT.phoneHref} className={item} style={{ color: "oklch(0.30 0.02 60)" }}>
          <Phone className="w-5 h-5" strokeWidth={1.8} />
          Appeler
        </a>
        <a href={CONTACT.mapsUrl} target="_blank" rel="noopener noreferrer" className={item}
          style={{ color: "oklch(0.30 0.02 60)" }}>
          <MapPin className="w-5 h-5" strokeWidth={1.8} />
          Itinéraire
        </a>
        {showReserve ? (
          <Link href="/reservation" className={`${item} text-white m-1.5 rounded-2xl`}
            style={{ backgroundColor: "oklch(0.58 0.13 148)" }}>
            <CalendarCheck className="w-5 h-5" strokeWidth={1.8} />
            Réserver
          </Link>
        ) : (
          FEATURES.MENU && pathname !== "/menu" && (
            <Link href="/menu" className={item} style={{ color: "oklch(0.30 0.02 60)" }}>
              <UtensilsCrossed className="w-5 h-5" strokeWidth={1.8} />
              La carte
            </Link>
          )
        )}
      </nav>
    </>
  );
}
