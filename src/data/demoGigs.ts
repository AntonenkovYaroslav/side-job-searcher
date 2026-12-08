/**
 * Демонстрационные подработки — постоянная часть ленты, а не аварийный режим.
 *
 * Правила:
 * - набор всегда подмешивается к тому, что вернул сервер (`mergeFeed`);
 * - заголовок, который уже пришёл с сервера, не дублируется;
 * - отклик и его отмена на демо-подработке хранятся в этом браузере
 *   (`localStorage`) и не требуют сервера и входа.
 */
import type { Application, Employer, Gig, PayType, WorkFormat } from "../types";

const MINUTE = 60_000;
const STORAGE_KEY = "smena.demo-replies";

export interface DemoReply {
  at: string;
  message: string;
}

/** Отклики на демо-подработки: id подработки → дата и текст отклика. */
export type DemoReplies = Record<string, DemoReply>;

type DemoRow = {
  id: string;
  employerId: number;
  title: string;
  pay: number;
  payType: PayType;
  format: WorkFormat;
  place: string;
  dayOffset: number;
  start: string;
  end: string;
  hours: number;
  urgent: boolean;
  noExperience: boolean;
  sameDayPay: boolean;
  autoCloseOnReply: boolean;
  tags: string[];
  summary: string;
  minutesAgo: number;
};

const EMPLOYERS: Employer[] = [
  { id: 1, name: "Даркстор «Полка»", city: "Москва", verified: true, confirmedPayouts: 3, closedGigs: 1, isNewAccount: false, createdAt: "2024-10-14T09:00:00.000Z" },
  { id: 2, name: "Гипермаркет «Восход»", city: "Москва", verified: true, confirmedPayouts: 2, closedGigs: 1, isNewAccount: false, createdAt: "2024-04-07T09:00:00.000Z" },
  { id: 3, name: "Кейтеринг «Своё место»", city: "Москва", verified: true, confirmedPayouts: 0, closedGigs: 0, isNewAccount: false, createdAt: "2024-11-23T09:00:00.000Z" },
  { id: 4, name: "Мастерская «Тёплый свет»", city: "Москва", verified: false, confirmedPayouts: 0, closedGigs: 0, isNewAccount: true, createdAt: "2025-11-26T09:00:00.000Z" },
  { id: 5, name: "Сервис «Хвостик»", city: "Москва", verified: true, confirmedPayouts: 1, closedGigs: 1, isNewAccount: false, createdAt: "2025-02-11T09:00:00.000Z" },
  { id: 6, name: "Бистро «Тёплый угол»", city: "Москва", verified: true, confirmedPayouts: 1, closedGigs: 1, isNewAccount: false, createdAt: "2024-07-06T09:00:00.000Z" },
  { id: 7, name: "Контент-бюро «Строка»", city: "Москва", verified: false, confirmedPayouts: 0, closedGigs: 0, isNewAccount: true, createdAt: "2025-11-13T09:00:00.000Z" },
  { id: 8, name: "Мебельный шоурум «Форма»", city: "Москва", verified: true, confirmedPayouts: 1, closedGigs: 1, isNewAccount: false, createdAt: "2025-01-02T09:00:00.000Z" },
  { id: 9, name: "Агентство «Городу»", city: "Москва", verified: true, confirmedPayouts: 0, closedGigs: 0, isNewAccount: false, createdAt: "2024-08-25T09:00:00.000Z" },
  { id: 10, name: "Клининг «ЧистоЛюкс»", city: "Москва", verified: true, confirmedPayouts: 0, closedGigs: 0, isNewAccount: false, createdAt: "2025-03-23T09:00:00.000Z" },
  { id: 11, name: "Студия «Верста»", city: "Москва", verified: false, confirmedPayouts: 0, closedGigs: 0, isNewAccount: true, createdAt: "2025-11-18T09:00:00.000Z" },
  { id: 12, name: "Кофейня «Полторы ложки»", city: "Москва", verified: true, confirmedPayouts: 1, closedGigs: 1, isNewAccount: false, createdAt: "2024-10-04T09:00:00.000Z" },
  { id: 13, name: "Служба доставки «Рядом»", city: "Москва", verified: true, confirmedPayouts: 0, closedGigs: 0, isNewAccount: false, createdAt: "2025-02-21T09:00:00.000Z" },
  { id: 14, name: "Продакшн «Кадр за кадром»", city: "Москва", verified: true, confirmedPayouts: 0, closedGigs: 0, isNewAccount: false, createdAt: "2024-12-23T09:00:00.000Z" },
];

const ROWS: DemoRow[] = [
  { id: "demo-raskleika", employerId: 9, title: "Расклейка объявлений у метро", pay: 900, payType: "task", format: "offline", place: "Красносельская", dayOffset: 0, start: "10:00", end: "12:00", hours: 2, urgent: true, noExperience: true, sameDayPay: true, autoCloseOnReply: true, tags: ["Промо", "Срочно", "Оплата в день"], summary: "Два часа расклейки на согласованных досках у трёх станций, оплата на месте.", minutesAgo: 25 },
  { id: "demo-pereezd", employerId: 8, title: "Помощь на переезде офиса", pay: 3000, payType: "shift", format: "offline", place: "Курская", dayOffset: 1, start: "09:00", end: "15:00", hours: 6, urgent: false, noExperience: true, sameDayPay: true, autoCloseOnReply: false, tags: ["Грузчик", "Оплата в день", "Без опыта"], summary: "Упаковать и перенести 20 рабочих мест на другой этаж, грузчики и тележки на месте.", minutesAgo: 40 },
  { id: "demo-lavka-noch", employerId: 2, title: "Ночная смена в круглосуточной лавке", pay: 2900, payType: "shift", format: "offline", place: "Алексеевская", dayOffset: 0, start: "21:00", end: "08:00", hours: 11, urgent: true, noExperience: true, sameDayPay: true, autoCloseOnReply: false, tags: ["Торговля", "Ночь", "Смена 11 часов"], summary: "Касса, приёмка и выкладка в маленькой лавке, напарник рядом, ночь спокойная.", minutesAgo: 55 },
  { id: "demo-fudkort", employerId: 6, title: "Помощь на фудкорте в обед", pay: 1400, payType: "shift", format: "offline", place: "Авиапарк", dayOffset: 0, start: "12:00", end: "16:00", hours: 4, urgent: true, noExperience: true, sameDayPay: true, autoCloseOnReply: true, tags: ["Общепит", "Обед", "Оплата в день"], summary: "Четыре часа в час пик: выдача заказов, зал, посуда. Деньги в конце смены.", minutesAgo: 70 },
  { id: "demo-sklad-stroy", employerId: 1, title: "Пересчёт коробок на складе стройматериалов", pay: 450, payType: "hour", format: "offline", place: "Некрасовка", dayOffset: 2, start: "08:00", end: "16:00", hours: 8, urgent: false, noExperience: true, sameDayPay: false, autoCloseOnReply: false, tags: ["Склад", "Без опыта", "Инвентаризация"], summary: "Инвентаризация стеллажа с плиткой и смесями: сканер, накладные, наставник.", minutesAgo: 110 },
  { id: "demo-master-klass", employerId: 4, title: "Ассистент на мастер-классе по керамике", pay: 1800, payType: "shift", format: "offline", place: "Кропоткинская", dayOffset: 3, start: "11:00", end: "17:00", hours: 6, urgent: false, noExperience: false, sameDayPay: false, autoCloseOnReply: false, tags: ["Творчество", "Мастер-класс", "Опыт не нужен"], summary: "Помочь разложить материалы и встретить 12 гостей, смена в тихой мастерской.", minutesAgo: 140 },
  { id: "demo-pvz-kurier", employerId: 13, title: "Курьер между пунктами выдачи", pay: 550, payType: "hour", format: "offline", place: "Белорусская", dayOffset: 1, start: "10:00", end: "18:00", hours: 8, urgent: false, noExperience: true, sameDayPay: true, autoCloseOnReply: false, tags: ["Курьер", "Оплата в день", "Пешком"], summary: "Носим посылки между тремя ПВЗ в радиусе километра, сумка и терминал выдаём.", minutesAgo: 160 },
  { id: "demo-uborka-prazdnik", employerId: 10, title: "Уборка после детского праздника", pay: 1600, payType: "task", format: "offline", place: "Бабушкинская", dayOffset: 0, start: "19:00", end: "22:00", hours: 3, urgent: true, noExperience: false, sameDayPay: true, autoCloseOnReply: true, tags: ["Клининг", "Вечер", "Оплата в день"], summary: "Три часа после праздника: зал, посуда, шарики. Инвентарь хозяев, оплата на месте.", minutesAgo: 185 },
  { id: "demo-chat-podderzhka", employerId: 7, title: "Ночная поддержка чата магазина", pay: 500, payType: "hour", format: "remote", place: "Удалённо", dayOffset: 1, start: "23:00", end: "03:00", hours: 4, urgent: false, noExperience: true, sameDayPay: false, autoCloseOnReply: false, tags: ["Удалённо", "Ночь", "Поддержка"], summary: "Отвечать по скрипту в чате интернет-магазина, четыре часа, ноутбук и интернет свои.", minutesAgo: 205 },
  { id: "demo-merch", employerId: 3, title: "Мерчендайзер в торговом центре на день", pay: 2600, payType: "shift", format: "offline", place: "Тёплый Стан", dayOffset: 4, start: "09:00", end: "18:00", hours: 9, urgent: false, noExperience: true, sameDayPay: false, autoCloseOnReply: false, tags: ["Мерчендайзинг", "Торговля", "Без опыта"], summary: "Выкладка сезонной коллекции в четырёх магазинах по маршрутному листу.", minutesAgo: 230 },
];

/** Сравниваем заголовки без регистра, ё и знаков: так дубликат с сервера виден сразу. */
function titleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/g, " ")
    .trim();
}

function scheduleFor(row: DemoRow): string {
  const day =
    row.dayOffset === 0 ? "Сегодня" : row.dayOffset === 1 ? "Завтра" : `Через ${row.dayOffset} дн.`;
  return `${day}, ${row.start}–${row.end}. Точное место и детали уточняются при отклике.`;
}

function demoGig(row: DemoRow, reply: DemoReply | null): Gig {
  const employer =
    EMPLOYERS.find((item) => item.id === row.employerId) ?? EMPLOYERS[0];
  const application: Application | null = reply
    ? { id: 1, status: "sent", message: reply.message, createdAt: reply.at }
    : null;

  return {
    id: row.id,
    demo: true,
    title: row.title,
    employer,
    pay: row.pay,
    payType: row.payType,
    format: row.format,
    place: row.place,
    city: "Москва",
    dayOffset: row.dayOffset,
    start: row.start,
    end: row.end,
    hours: row.hours,
    urgent: row.urgent,
    noExperience: row.noExperience,
    sameDayPay: row.sameDayPay,
    autoCloseOnReply: row.autoCloseOnReply,
    closed: Boolean(reply) && row.autoCloseOnReply,
    tags: row.tags,
    summary: row.summary,
    description: row.summary,
    requirements: [],
    schedule: scheduleFor(row),
    contact: {
      name: "Демо-подработка",
      phone: "—",
      note: "Отклик сохраняется в этом браузере, работодателю он не уходит",
    },
    publishedAt: new Date(Date.now() - row.minutesAgo * MINUTE).toISOString(),
    applicationsCount: reply ? 1 : 0,
    responded: Boolean(reply),
    respondedAt: reply?.at ?? null,
    isOwner: false,
    myApplication: application,
  };
}

export function isDemoGig(gig: Gig): boolean {
  return gig.demo === true;
}

/** Демо-набор с учётом откликов, сохранённых в этом браузере. */
export function demoGigs(replies: DemoReplies = {}): Gig[] {
  return ROWS.map((row) => demoGig(row, replies[row.id] ?? null));
}

/**
 * Лента = то, что отдал сервер, плюс демо-подработки, которых на сервере нет.
 * Порядок серверных не меняется, демо-подработки идут после них.
 */
export function mergeFeed(serverGigs: Gig[], replies: DemoReplies): Gig[] {
  const known = new Set(serverGigs.map((gig) => titleKey(gig.title)));
  const extra = demoGigs(replies).filter((gig) => !known.has(titleKey(gig.title)));
  return extra.length ? [...serverGigs, ...extra] : serverGigs;
}

export function readDemoReplies(): DemoReplies {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    const result: DemoReplies = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      const reply = value as Partial<DemoReply> | null;
      if (reply && typeof reply.at === "string") {
        result[id] = { at: reply.at, message: typeof reply.message === "string" ? reply.message : "" };
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function writeDemoReplies(replies: DemoReplies) {
  try {
    if (Object.keys(replies).length) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(replies));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Приватный режим: отклики живут до перезагрузки страницы.
  }
}
