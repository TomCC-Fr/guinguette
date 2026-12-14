export const FEATURES = {
  MENU: true,
  EQUIPE: false,
  INFOS : true,
  PLANNING : true,
  RESERVATION : true
};

export const ALERT_BANNER = {
  enabled: false,//
  message: "Le 25 avril, soirée Tapas en écoutant Pompas et Solo",
};

/* ── SAISON ──
   En dehors de ces dates, le site affiche automatiquement
   un bandeau « fermé pour la saison ».
   Pensez à mettre les dates à jour chaque année. */
export const SEASON = {
  openFrom: "2027-04-01",   // première date d'ouverture (AAAA-MM-JJ)
  openUntil: "2027-09-30",  // dernière date d'ouverture
  closedMessage: "La guinguette hiberne ! Réouverture au printemps 2027 🌿",
};

export function isSeasonOpen(date = new Date()) {
  const d = date.toISOString().split("T")[0];
  return d >= SEASON.openFrom && d <= SEASON.openUntil;
}
