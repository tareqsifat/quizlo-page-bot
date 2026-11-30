// Bangladesh is UTC+6 all year, with no daylight saving.
const OFFSET = 6 * 3600;

/** YYYY-MM-DD in Dhaka for a unix time. */
export const dhakaDate = (unix: number) => new Date((unix + OFFSET) * 1000).toISOString().slice(0, 10);

/** Unix time of HH:MM on a Dhaka date. */
export const dhakaUnix = (date: string, time: string) => Date.parse(`${date}T${time}:00+06:00`) / 1000;

/** 14:00 UTC becomes "রাত ৮টা", 14:30 UTC "রাত ৮:৩০টা". */
export function bnTime(unix: number): string {
  const d = new Date((unix + OFFSET) * 1000);
  const h = d.getUTCHours();
  const period =
    h < 4 ? "রাত" : h < 6 ? "ভোর" : h < 12 ? "সকাল" : h < 15 ? "দুপুর" : h < 18 ? "বিকাল" : h < 20 ? "সন্ধ্যা" : "রাত";
  const minutes = String(d.getUTCMinutes()).padStart(2, "0");
  return `${period} ${bn(`${h % 12 || 12}${minutes === "00" ? "" : `:${minutes}`}`)}টা`;
}

export const bn = (v: number | string) => String(v).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);
