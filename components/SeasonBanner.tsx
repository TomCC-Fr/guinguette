"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { SEASON, isSeasonOpen } from "@/lib/features";
import { isStaffPath } from "@/components/MobileActionBar";

// Bandeau affiché automatiquement en dehors des dates de saison (lib/features.ts)
export default function SeasonBanner() {
  const pathname = usePathname();
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    setClosed(!isSeasonOpen());
  }, []);

  if (!closed || isStaffPath(pathname)) return null;

  return (
    <div
      className="text-center px-4 py-2.5 text-sm font-body font-semibold tracking-wide text-white"
      style={{ backgroundColor: "var(--color-terracotta)" }}
    >
      {SEASON.closedMessage}
    </div>
  );
}
