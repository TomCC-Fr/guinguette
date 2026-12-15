// Depuis décembre 2026, accepter un extra crée aussi un horaire (staff_shifts) marqué « Extra ».
// Les extras attribués qui ont déjà leur horaire ne doivent donc plus être affichés ni comptés
// une seconde fois. Les extras attribués avant ce changement (sans horaire) restent affichés.

type Client = { from: (table: string) => any };

export const EXTRA_NOTE_PREFIX = "Extra";

export function extraShiftNote(description: string | null | undefined) {
  return description ? `${EXTRA_NOTE_PREFIX} · ${description}` : EXTRA_NOTE_PREFIX;
}

export async function dropExtrasWithShift<T extends { starts_at: string }>(
  supabase: Client,
  extras: T[],
  employeeOf: (extra: T) => string | null | undefined,
): Promise<T[]> {
  if (!extras.length) return extras;
  const starts = [...new Set(extras.map((extra) => extra.starts_at))];
  const { data, error } = await supabase.from("staff_shifts").select("employee_id, starts_at").in("starts_at", starts);
  if (error) return extras;
  const keys = new Set((data ?? []).map((shift: { employee_id: string; starts_at: string }) => `${shift.employee_id}|${new Date(shift.starts_at).getTime()}`));
  return extras.filter((extra) => !keys.has(`${employeeOf(extra)}|${new Date(extra.starts_at).getTime()}`));
}
