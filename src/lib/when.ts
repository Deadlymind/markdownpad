import { t } from "@/i18n";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "5 minutes ago", and after a week the date. The browser knows how to say it in every language. */
export function ago(at: number, now: number, language: string): string {
  const age = now - at;
  if (age < MINUTE) return t("just now");
  const say = new Intl.RelativeTimeFormat(language, { numeric: "auto" });
  if (age < HOUR) return say.format(-Math.floor(age / MINUTE), "minute");
  if (age < DAY) return say.format(-Math.floor(age / HOUR), "hour");
  if (age < 7 * DAY) return say.format(-Math.floor(age / DAY), "day");
  return new Intl.DateTimeFormat(language, { day: "numeric", month: "short", ...yearOf(at, now) }).format(at);
}

/** The year goes without saying as long as it is this one. */
const yearOf = (at: number, now: number): { year?: "numeric" } => (new Date(at).getFullYear() === new Date(now).getFullYear() ? {} : { year: "numeric" });

const dayOf = (at: number) => {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

/** "today", "yesterday", or the date. */
export function day(at: number, now: number, language: string): string {
  // Rounded, because a day on which the clocks change is an hour shorter or longer.
  const days = Math.round((dayOf(now) - dayOf(at)) / DAY);
  if (days < 2) return new Intl.RelativeTimeFormat(language, { numeric: "auto" }).format(-days, "day");
  return new Intl.DateTimeFormat(language, { weekday: "long", day: "numeric", month: "long", ...yearOf(at, now) }).format(at);
}

export const clock = (at: number, language: string): string => new Intl.DateTimeFormat(language, { hour: "numeric", minute: "2-digit" }).format(at);

/** Languages without capitals stay as they are. */
export const capital = (text: string, language: string): string => text.charAt(0).toLocaleUpperCase(language) + text.slice(1);
