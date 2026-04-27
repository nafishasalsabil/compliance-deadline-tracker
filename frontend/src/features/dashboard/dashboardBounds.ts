export type DashboardRangeMode = "week" | "month" | "quarter" | "year";

type DashboardBoundsOptions =
  | {
      /** 1-4 */
      quarter?: 1 | 2 | 3 | 4;
      year?: number;
    }
  | undefined;

export function getDashboardBounds(mode: DashboardRangeMode, now = new Date(), opts: DashboardBoundsOptions = undefined) {
  const thisStart = new Date(now);
  const thisEnd = new Date(now);

  if (mode === "week") {
    const day = thisStart.getDay();
    const toMonday = day === 0 ? -6 : 1 - day;
    thisStart.setDate(thisStart.getDate() + toMonday);
    thisStart.setHours(0, 0, 0, 0);
    thisEnd.setTime(thisStart.getTime());
    thisEnd.setDate(thisStart.getDate() + 6);
    thisEnd.setHours(23, 59, 59, 999);
  } else if (mode === "month") {
    thisStart.setDate(1);
    thisStart.setHours(0, 0, 0, 0);
    thisEnd.setMonth(thisStart.getMonth() + 1, 0);
    thisEnd.setHours(23, 59, 59, 999);
  } else if (mode === "quarter") {
    const year = opts?.year ?? thisStart.getFullYear();
    const q =
      opts?.quarter ??
      ((Math.floor(thisStart.getMonth() / 3) + 1) as 1 | 2 | 3 | 4);
    const qStartMonth = (q - 1) * 3;

    thisStart.setFullYear(year, qStartMonth, 1);
    thisStart.setHours(0, 0, 0, 0);
    thisEnd.setTime(thisStart.getTime());
    thisEnd.setMonth(qStartMonth + 3, 0); // last day of quarter
    thisEnd.setHours(23, 59, 59, 999);
  } else {
    // year
    thisStart.setMonth(0, 1);
    thisStart.setHours(0, 0, 0, 0);
    thisEnd.setTime(thisStart.getTime());
    thisEnd.setFullYear(thisStart.getFullYear() + 1, 0, 0); // Dec 31 of thisStart year
    thisEnd.setHours(23, 59, 59, 999);
  }

  const spanMs = thisEnd.getTime() - thisStart.getTime() + 1;
  const prevEnd = new Date(thisStart.getTime() - 1);
  prevEnd.setHours(23, 59, 59, 999);
  const prevStart = new Date(prevEnd.getTime() - spanMs + 1);
  prevStart.setHours(0, 0, 0, 0);

  return { thisStart, thisEnd, prevStart, prevEnd };
}

export function dateKeyLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function parseDueKey(iso: string): string {
  if (!iso) return "";
  if (iso.length >= 10 && iso[4] === "-" && iso[7] === "-") return iso.slice(0, 10);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return dateKeyLocal(d);
}
