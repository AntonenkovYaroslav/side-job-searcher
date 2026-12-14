/**
 * Демонстрационные подработки на случай, когда страница открыта без бэкенда
 * (статический хостинг или превью без API). Состав повторяет серверный сид.
 */
import type { Employer, Gig, PayType, WorkCategory, WorkFormat } from "../types";

type DemoRow = {
  id: string;
  employerId: number;
  title: string;
  pay: number;
  payType: PayType;
  category?: WorkCategory;
  format: WorkFormat;
  place: string;
  area?: string;
  city?: string;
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
  applicationsCount: number;
  minutesAgo: number;
  workersNeeded?: number;
};

const MINUTE = 60_000;

function inferCategory(row: DemoRow): WorkCategory {
  if (row.category) return row.category;
  const text = `${row.title} ${row.tags.join(" ")}`.toLowerCase();
  if (/курьер|доставк/.test(text)) return "delivery";
  if (/грузчик|разгруз|склад/.test(text)) return "loaders";
  if (/строй|ремонт/.test(text)) return "construction";
  if (/уборк|клининг/.test(text)) return "cleaning";
  if (/разнорабоч|помощник|сборк|помощь/.test(text)) return "handyman";
  return "other";
}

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
  { id: 15, name: "Балтийские смены", city: "Светлогорск", verified: false, confirmedPayouts: 0, closedGigs: 0, isNewAccount: true, createdAt: "2026-11-26T09:00:00.000Z" },
];

const ROWS: DemoRow[] = [
  { id: "demo-kurier-vecher", employerId: 1, title: "Курьер на вечер по центру", pay: 2500, payType: "shift", format: "offline", place: "Хамовники", dayOffset: 0, start: "18:00", end: "23:00", hours: 5, urgent: true, noExperience: true, sameDayPay: true, autoCloseOnReply: true, tags: ["Курьер", "Срочно", "Оплата в день"], summary: "Пять часов пеших доставок по Хамовникам и Остоженке, оплата на руки после смены.", applicationsCount: 0, minutesAgo: 25 },
  { id: "demo-vykladka-noch", employerId: 2, title: "Выкладка товара в зале, ночная смена", pay: 3200, payType: "shift", format: "offline", place: "Лефортово", dayOffset: 0, start: "22:00", end: "06:00", hours: 8, urgent: true, noExperience: true, sameDayPay: true, autoCloseOnReply: false, tags: ["Склад", "Ночь", "Без опыта"], summary: "Ночная выкладка на полки, наставник рядом, оплата в конце смены.", applicationsCount: 0, minutesAgo: 48 },
  { id: "demo-sborka-zakazov", employerId: 1, title: "Сборка заказов на складе", pay: 420, payType: "hour", format: "offline", place: "Сокол", dayOffset: 1, start: "09:00", end: "15:00", hours: 6, urgent: false, noExperience: true, sameDayPay: true, autoCloseOnReply: false, tags: ["Склад", "Без опыта", "Оплата в день"], summary: "Собираем заказы по терминалу, шесть часов, оплата в день смены.", applicationsCount: 0, minutesAgo: 95 },
  { id: "demo-vygul-sobak", employerId: 5, title: "Выгул собак утренним маршрутом", pay: 450, payType: "hour", format: "offline", place: "Пресня", dayOffset: 0, start: "07:30", end: "09:30", hours: 2, urgent: false, noExperience: true, sameDayPay: true, autoCloseOnReply: true, tags: ["Питомцы", "Утро", "Без опыта"], summary: "Два часа прогулок по Патриаршим прудам, три собаки, оплата в тот же день.", applicationsCount: 0, minutesAgo: 130 },
  { id: "demo-pomoshch-kuhnya", employerId: 6, title: "Помощь на кухне, ужинная смена", pay: 2400, payType: "shift", format: "offline", place: "Павелецкая", dayOffset: 0, start: "17:00", end: "23:00", hours: 6, urgent: true, noExperience: false, sameDayPay: true, autoCloseOnReply: false, tags: ["Общепит", "Кухня", "Оплата в день"], summary: "Заготовки и мойка на ужин в бистро на 40 посадок, деньги в конце смены.", applicationsCount: 0, minutesAgo: 175 },
  { id: "demo-nabor-teksta", employerId: 7, title: "Набор текста и проверка контактов", pay: 500, payType: "task", format: "remote", place: "Удалённо", dayOffset: 0, start: "12:00", end: "20:00", hours: 3, urgent: false, noExperience: true, sameDayPay: true, autoCloseOnReply: true, tags: ["Удалённо", "Без опыта", "Тексты"], summary: "Перенести 40 карточек компаний в таблицу и сверить телефоны, оплата вечером.", applicationsCount: 0, minutesAgo: 210 },
  { id: "demo-razgruzka-mebeli", employerId: 8, title: "Разгрузка мебели в шоуруме", pay: 2000, payType: "task", format: "offline", place: "Таганка", dayOffset: 1, start: "10:00", end: "13:00", hours: 3, urgent: true, noExperience: true, sameDayPay: true, autoCloseOnReply: false, tags: ["Грузчик", "Срочно", "Оплата в день"], summary: "Разгрузить две машины мебели, три часа, деньги сразу после разгрузки.", applicationsCount: 0, minutesAgo: 245 },
  { id: "demo-foto-tovarov", employerId: 4, title: "Фотограф товаров для маркетплейса", pay: 1200, payType: "task", format: "remote", place: "Удалённо", dayOffset: 1, start: "10:00", end: "18:00", hours: 3, urgent: false, noExperience: true, sameDayPay: false, autoCloseOnReply: true, tags: ["Фото", "Удалённо", "Своя техника"], summary: "25 карточек керамики на белом фоне, снимаем у себя, дедлайн — два дня.", applicationsCount: 0, minutesAgo: 300 },
  { id: "demo-uborka-remont", employerId: 10, title: "Уборка квартиры после ремонта", pay: 3500, payType: "task", format: "offline", place: "Басманный", dayOffset: 2, start: "09:00", end: "14:00", hours: 5, urgent: false, noExperience: false, sameDayPay: true, autoCloseOnReply: false, tags: ["Клининг", "Опыт", "Оплата в день"], summary: "Квартира 78 м² после ремонта, бригада из трёх человек, деньги на месте.", applicationsCount: 0, minutesAgo: 360 },
  { id: "demo-verstka", employerId: 11, title: "Вёрстка текста в админке сайта", pay: 1500, payType: "task", format: "remote", place: "Удалённо", dayOffset: 3, start: "10:00", end: "19:00", hours: 4, urgent: false, noExperience: false, sameDayPay: false, autoCloseOnReply: true, tags: ["Удалённо", "Вёрстка", "Опыт"], summary: "Перенести 12 статей в CMS с заголовками и картинками, дедлайн — два дня.", applicationsCount: 0, minutesAgo: 420 },
  { id: "demo-oficiant", employerId: 3, title: "Официант на банкет", pay: 2800, payType: "shift", format: "offline", place: "Арбат", dayOffset: 3, start: "16:00", end: "23:00", hours: 7, urgent: false, noExperience: false, sameDayPay: false, autoCloseOnReply: false, tags: ["Общепит", "Банкет", "Опыт от 6 месяцев"], summary: "Свадебный банкет на 90 гостей, форма и чаевые, оплата в течение трёх дней.", applicationsCount: 0, minutesAgo: 480 },
  { id: "demo-barista-utro", employerId: 12, title: "Бариста на утреннюю смену", pay: 2200, payType: "shift", format: "offline", place: "Пречистенка", dayOffset: 1, start: "07:30", end: "14:00", hours: 6, urgent: false, noExperience: false, sameDayPay: true, autoCloseOnReply: false, tags: ["Кофейня", "Утро", "Опыт"], summary: "Утренний поток в кофейне на 20 посадок, чаевые остаются вам.", applicationsCount: 0, minutesAgo: 520 },
  { id: "demo-velokurier", employerId: 13, title: "Велокурьер на день", pay: 600, payType: "hour", format: "offline", place: "Сокольники", dayOffset: 0, start: "11:00", end: "20:00", hours: 9, urgent: true, noExperience: true, sameDayPay: true, autoCloseOnReply: true, tags: ["Курьер", "Велосипед", "Бонусы"], summary: "Девять часов доставок на своём велосипеде, бонус за 20 заказов — 800 ₽.", applicationsCount: 0, minutesAgo: 560 },
  { id: "demo-pomoshchnik-semki", employerId: 14, title: "Помощник на съёмочной площадке", pay: 2600, payType: "shift", format: "offline", place: "Даниловский", dayOffset: 5, start: "08:00", end: "19:00", hours: 11, urgent: false, noExperience: true, sameDayPay: false, autoCloseOnReply: false, tags: ["Съёмки", "Смена 11 часов", "Без опыта"], summary: "Одиннадцать часов на площадке рекламного ролика: реквизит, свет, обеды.", applicationsCount: 0, minutesAgo: 600 },
  { id: "demo-promouter", employerId: 9, title: "Промоутер на выходные", pay: 1800, payType: "shift", format: "offline", place: "Тверская", dayOffset: 4, start: "12:00", end: "18:00", hours: 6, urgent: false, noExperience: true, sameDayPay: true, autoCloseOnReply: false, tags: ["Промо", "Выходные", "Без опыта"], summary: "Раздача листовок у метро и консультация прохожих, два дня по шесть часов.", applicationsCount: 0, minutesAgo: 660 },
  { id: "demo-vyezd-svetlogorsk", employerId: 15, title: "Помощник на выездной смене в Светлогорске", pay: 2800, payType: "shift", format: "offline", place: "Центральный район", area: "Калининградская область", city: "Светлогорск", dayOffset: 2, start: "09:00", end: "17:00", hours: 8, urgent: false, noExperience: true, sameDayPay: true, autoCloseOnReply: false, tags: ["Выездная смена", "Без опыта", "Транспорт"], summary: "Помочь с подготовкой площадки, трансфер из Калининграда и обед включены.", applicationsCount: 0, minutesAgo: 90 },
];

export const DEMO_GIGS: Gig[] = ROWS.map(({ minutesAgo, employerId, ...row }) => ({
  ...row,
  category: inferCategory({ ...row, employerId, minutesAgo }),
  area: row.area ?? "",
  city: row.city ?? "Москва",
  workersNeeded: row.workersNeeded ?? 1,
  peopleNeeded: row.workersNeeded ?? 1,
  paymentTerms: "",
  transportConditions: "",
  accessConditions: "",
  employer:
    EMPLOYERS.find((item) => item.id === employerId) ??
    ({ id: employerId, name: "Демо-работодатель", city: "Москва", verified: false, confirmedPayouts: 0, closedGigs: 0, isNewAccount: false, createdAt: new Date().toISOString() } as Employer),
  closed: false,
  description: row.summary,
  requirements: [],
  schedule: `${row.dayOffset === 0 ? "Сегодня" : "Через " + row.dayOffset + " дн."}, ${row.start}–${row.end}. Подробности уточняйте в переписке.`,
  contact: { name: "Демо-режим", phone: "—", note: "Отклики недоступны без сервера" },
  publishedAt: new Date(Date.now() - minutesAgo * MINUTE).toISOString(),
  responded: false,
  respondedAt: null,
  isOwner: false,
  myApplication: null,
}));
