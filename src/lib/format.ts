import { PAY_TYPE_LABEL, type Gig, type PayType } from "../types";

const money = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

export function formatMoney(value: number): string {
  return money.format(value).replace(/\u00A0/g, "\u2009");
}

export function formatPay(gig: Gig): string {
  return `${formatMoney(gig.pay)} ₽`;
}

export function payUnit(gig: Gig): string {
  return PAY_TYPE_LABEL[gig.payType];
}

/** Сумма, приведённая к смене: почасовые считаем как 8 часов. Нужна только для фильтра «Оплата от». */
export function payPerShift(gig: Gig): number {
  if (gig.payType === "hour") return Math.round(gig.pay * 8);
  return gig.pay;
}

export function payTypeLabel(type: PayType): string {
  return PAY_TYPE_LABEL[type];
}

function startOfToday(): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
}

export function dateForOffset(offset: number): Date {
  const date = startOfToday();
  date.setDate(date.getDate() + offset);
  return date;
}

const shortDate = new Intl.DateTimeFormat("ru-RU", { weekday: "short", day: "numeric", month: "short" });
const longDate = new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long" });

export function dateLabel(offset: number): string {
  if (offset === 0) return "Сегодня";
  if (offset === 1) return "Завтра";
  const text = shortDate.format(dateForOffset(offset));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function longDateLabel(offset: number): string {
  if (offset === 0) return "сегодня";
  if (offset === 1) return "завтра";
  return longDate.format(dateForOffset(offset));
}

export function timeRange(gig: Pick<Gig, "start" | "end">): string {
  return `${gig.start}–${gig.end}`;
}

export function plural(count: number, one: string, few: string, many: string): string {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

export function gigsWord(count: number): string {
  return plural(count, "подработка", "подработки", "подработок");
}

export function hoursWord(hours: number): string {
  return plural(Math.round(hours), "час", "часа", "часов");
}

/** «18:00» → 1080. Невалидная строка даёт NaN. */
export function minutesOf(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

export function isPhoneLike(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  return digits.length >= 10 && digits.length <= 15 && !/[a-zа-яё]/i.test(value.replace(/@[\w.]+/gi, ""));
}

export function isTelegramLike(value: string): boolean {
  return /^@[a-z0-9_]{4,32}$/i.test(value.trim());
}

/** «2 часа назад» из ISO-даты публикации. */
export function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 1) return "только что";
  if (minutes < 60) return `${minutes} ${plural(minutes, "минуту", "минуты", "минут")} назад`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${plural(hours, "час", "часа", "часов")} назад`;
  const days = Math.round(hours / 24);
  if (days === 1) return "вчера";
  if (days < 7) return `${days} ${plural(days, "день", "дня", "дней")} назад`;
  return new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
}

export function payoutsWord(count: number): string {
  return plural(count, "выплата", "выплаты", "выплат");
}

export function responsesWord(count: number): string {
  return plural(count, "отклик", "отклика", "откликов");
}

