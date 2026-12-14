import PDFDocument from "pdfkit";

type CalendarItem = {
  starts_at: string;
  ends_at: string;
  detail: string;
  kind: "service" | "extra";
};

const TIME_ZONE = "Europe/Paris";
const START_HOUR = 8;
const END_HOUR = 27; // La grille couvre les services jusqu'à 03:00.
const HOUR_HEIGHT = 20;
const GRID_TOP = 132;
const GRID_HEIGHT = (END_HOUR - START_HOUR) * HOUR_HEIGHT;
const PAGE_WIDTH = 841.89;
const PAGE_HEIGHT = 595.28;
const MARGIN = 28;
const TIME_COL_WIDTH = 38;
const GRID_GAP = 4;
const DAY_GAP = 4;
const GRID_LEFT = MARGIN + TIME_COL_WIDTH + GRID_GAP;
const DAY_WIDTH = (PAGE_WIDTH - MARGIN * 2 - TIME_COL_WIDTH - GRID_GAP - DAY_GAP * 6) / 7;

function partsInParis(value: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(value));
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: get("year"), month: get("month"), day: get("day"), hour: get("hour"), minute: get("minute") };
}
function dateAtNoon(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
}
function dateKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
}
function dayKey(value: string) {
  const p = partsInParis(value);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}
function minuteOfDay(value: string) {
  const p = partsInParis(value);
  return p.hour * 60 + p.minute;
}
function timeLabel(value: string) {
  const p = partsInParis(value);
  return `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}
function dayLabel(value: Date) {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "UTC", weekday: "short", day: "2-digit", month: "short",
  }).format(value).replace(".", "");
}
function formatWeek(date: string) {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "UTC", day: "numeric", month: "long", year: "numeric",
  }).format(dateAtNoon(date));
}
function toBuffer(document: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.on("error", reject);
    document.end();
  });
}

/** Génère une vraie vue calendrier hebdomadaire, proche de la grille de l'administration. */
export async function createStaffWeeklyCalendarPdf(input: {
  employeeName: string;
  weekStart: string;
  items: CalendarItem[];
  totalMinutes: number;
}) {
  const doc = new PDFDocument({
    size: "A4", layout: "landscape",
    margins: { top: 24, bottom: 24, left: MARGIN, right: MARGIN },
    autoFirstPage: false,
  });
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = dateAtNoon(input.weekStart);
    date.setUTCDate(date.getUTCDate() + index);
    return date;
  });
  const grouped = days.map((day) => input.items
    .filter((item) => dayKey(item.starts_at) === dateKey(day))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
  const pages = Math.max(1, ...grouped.map((items) => Math.ceil(items.length / 5)));
  const totalHours = `${Math.floor(input.totalMinutes / 60)} h${input.totalMinutes % 60 ? ` ${String(input.totalMinutes % 60).padStart(2, "0")}` : ""}`;

  for (let page = 0; page < pages; page++) {
    doc.addPage();
    // En-tête aux couleurs de la guinguette.
    doc.fillColor("#0f684f").font("Helvetica-Bold").fontSize(9)
      .text("LA GUINGUETTE DU PÈRE CHAPUIS", MARGIN, 25, { characterSpacing: 1.2 });
    doc.fillColor("#211f1d").font("Helvetica-Bold").fontSize(21)
      .text("PLANNING HEBDOMADAIRE", MARGIN, 43);
    doc.fillColor("#78716c").font("Helvetica").fontSize(9)
      .text(`${input.employeeName}  ·  Semaine du ${formatWeek(input.weekStart)}  ·  ${totalHours} prévus`, MARGIN, 73);
    if (page > 0) {
      doc.fillColor("#78716c").fontSize(8)
        .text(`Suite du planning · ${page + 1}/${pages}`, PAGE_WIDTH - 150, 75, { width: 120, align: "right" });
    }

    // En-têtes des sept jours.
    days.forEach((day, index) => {
      const x = GRID_LEFT + index * (DAY_WIDTH + DAY_GAP);
      doc.roundedRect(x, 99, DAY_WIDTH, 27, 5).fill("#f1f5f2");
      doc.fillColor("#292524").font("Helvetica-Bold").fontSize(8)
        .text(dayLabel(day), x + 2, 108, { width: DAY_WIDTH - 4, align: "center", lineBreak: false });
    });

    // Grille horaire commune à tous les jours, de 08:00 à 03:00.
    for (let hour = START_HOUR; hour <= END_HOUR; hour++) {
      const y = GRID_TOP + (hour - START_HOUR) * HOUR_HEIGHT;
      doc.strokeColor(hour % 2 === 0 ? "#e7e5e4" : "#f1f0ee").lineWidth(hour % 2 === 0 ? 0.55 : 0.3);
      doc.moveTo(GRID_LEFT, y).lineTo(PAGE_WIDTH - MARGIN, y).stroke();
      if (hour < END_HOUR && hour % 2 === 0) {
        doc.fillColor("#78716c").font("Helvetica").fontSize(7)
          .text(`${String(hour % 24).padStart(2, "0")}:00`, MARGIN, y - 4, { width: TIME_COL_WIDTH - 5, align: "right" });
      }
    }

    days.forEach((day, dayIndex) => {
      const x = GRID_LEFT + dayIndex * (DAY_WIDTH + DAY_GAP);
      const columnItems = grouped[dayIndex].slice(page * 5, page * 5 + 5);

      // Fond de colonne et séparateurs verticaux.
      doc.strokeColor("#e7e5e4").lineWidth(0.5)
        .moveTo(x, GRID_TOP).lineTo(x, GRID_TOP + GRID_HEIGHT).stroke();
      doc.strokeColor("#e7e5e4")
        .moveTo(x + DAY_WIDTH, GRID_TOP).lineTo(x + DAY_WIDTH, GRID_TOP + GRID_HEIGHT).stroke();

      if (columnItems.length === 0 && page === 0) {
        doc.fillColor("#a8a29e").font("Helvetica").fontSize(9)
          .text("—", x, GRID_TOP + 14, { width: DAY_WIDTH, align: "center" });
      }

      columnItems.forEach((item) => {
        const startMinute = minuteOfDay(item.starts_at);
        let endMinute = minuteOfDay(item.ends_at);
        if (dayKey(item.ends_at) !== dayKey(item.starts_at)) endMinute += 1440;
        const startOffset = Math.max(START_HOUR * 60, startMinute) - START_HOUR * 60;
        const endOffset = Math.min(END_HOUR * 60, endMinute) - START_HOUR * 60;
        const top = GRID_TOP + (startOffset / 60) * HOUR_HEIGHT + 1;
        const height = Math.max(17, ((endOffset - startOffset) / 60) * HOUR_HEIGHT - 2);
        const isExtra = item.kind === "extra";
        const fill = isExtra ? "#fff1e6" : "#e8f5ee";
        const border = isExtra ? "#e9a66d" : "#79b99a";
        const ink = isExtra ? "#93400e" : "#145c46";

        doc.roundedRect(x + 2, top, DAY_WIDTH - 4, height, 4).fill(fill);
        doc.roundedRect(x + 2, top, DAY_WIDTH - 4, height, 4).lineWidth(0.8).strokeColor(border).stroke();
        doc.fillColor(ink).font("Helvetica-Bold").fontSize(8)
          .text(`${timeLabel(item.starts_at)} – ${timeLabel(item.ends_at)}`, x + 6, top + 5, {
            width: DAY_WIDTH - 12, height: 11, ellipsis: true, lineBreak: false,
          });
        if (height >= 32) {
          doc.fillColor(ink).font("Helvetica").fontSize(6.5)
            .text(isExtra ? "SERVICE EXTRA" : "SERVICE PRÉVU", x + 6, top + 17, {
              width: DAY_WIDTH - 12, height: 9, lineBreak: false,
            });
        }
        if (item.detail.trim() && height >= 46) {
          doc.fillColor("#57534e").font("Helvetica").fontSize(6.5)
            .text(item.detail.trim(), x + 6, top + 28, {
              width: DAY_WIDTH - 12, height: height - 31, ellipsis: true,
            });
        }
      });
    });

    doc.fillColor("#a8a29e").font("Helvetica").fontSize(7)
      .text("Planning transmis par l'administration · En cas de question, contacte ton responsable.", MARGIN, 568, {
        width: PAGE_WIDTH - MARGIN * 2, align: "center",
      });
  }
  return toBuffer(doc);
}
