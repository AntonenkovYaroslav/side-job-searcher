import { hashPassword } from "./auth.mjs";
import { transaction } from "./db.mjs";

export const DEMO_PASSWORD = "123456";

const DAY = 24 * 60 * 60 * 1000;

/** ISO-время начала: сегодня + offset дней в HH:MM (локальное время сервера). */
function startsAtFor(dayOffset, time) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + dayOffset);
  const [hours, minutes] = time.split(":").map(Number);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

function ago(minutes) {
  return new Date(Date.now() - minutes * 60_000).toISOString();
}

function daysAgo(days) {
  return new Date(Date.now() - days * DAY).toISOString();
}

function categoryForGig(gig) {
  if (gig.category) return gig.category;
  const text = `${gig.title} ${(gig.tags ?? []).join(" ")}`.toLowerCase();
  if (/курьер|доставк/.test(text)) return "delivery";
  if (/грузчик|разгруз|склад/.test(text)) return "loaders";
  if (/строй|ремонт/.test(text)) return "construction";
  if (/уборк|клининг/.test(text)) return "cleaning";
  if (/разнорабоч|помощник|сборк|помощь/.test(text)) return "handyman";
  return "other";
}

const EMPLOYERS = [
  { key: "polka", name: "Даркстор «Полка»", login: "employer@demo.ru", verified: 1, age: 420 },
  { key: "voskhod", name: "Гипермаркет «Восход»", login: "voskhod@demo.ru", verified: 1, age: 610 },
  { key: "mesto", name: "Кейтеринг «Своё место»", login: "mesto@demo.ru", verified: 1, age: 380 },
  { key: "svet", name: "Мастерская «Тёплый свет»", login: "svet@demo.ru", verified: 0, age: 12 },
  { key: "hvostik", name: "Сервис «Хвостик»", login: "hvostik@demo.ru", verified: 1, age: 300 },
  { key: "ugol", name: "Бистро «Тёплый угол»", login: "ugol@demo.ru", verified: 1, age: 520 },
  { key: "stroka", name: "Контент-бюро «Строка»", login: "stroka@demo.ru", verified: 0, age: 25 },
  { key: "forma", name: "Мебельный шоурум «Форма»", login: "forma@demo.ru", verified: 1, age: 340 },
  { key: "gorodu", name: "Агентство «Городу»", login: "gorodu@demo.ru", verified: 1, age: 470 },
  { key: "chisto", name: "Клининг «ЧистоЛюкс»", login: "chisto@demo.ru", verified: 1, age: 260 },
  { key: "versta", name: "Студия «Верста»", login: "versta@demo.ru", verified: 0, age: 20 },
  { key: "poltory", name: "Кофейня «Полторы ложки»", login: "poltory@demo.ru", verified: 1, age: 430 },
  { key: "ryadom", name: "Служба доставки «Рядом»", login: "ryadom@demo.ru", verified: 1, age: 290 },
  { key: "kadr", name: "Продакшн «Кадр за кадром»", login: "kadr@demo.ru", verified: 1, age: 350 },
  { key: "baltika", name: "Балтийские смены", login: "baltika@demo.ru", verified: 0, age: 18 },
];

const WORKERS = [
  { login: "seeker@demo.ru", name: "Алексей Смирнов" },
  { login: "maria@demo.ru", name: "Мария Ковалёва" },
  { login: "igor@demo.ru", name: "Игорь Лебедев" },
  { login: "sofia@demo.ru", name: "София Гринько" },
  { login: "pavel@demo.ru", name: "Павел Ерохин" },
  { login: "anna@demo.ru", name: "Анна Мельникова" },
  { login: "denis@demo.ru", name: "Денис Орлов" },
  { login: "kate@demo.ru", name: "Екатерина Волкова" },
  { login: "roma@demo.ru", name: "Роман Титов" },
  { login: "yulia@demo.ru", name: "Юлия Белова" },
];

const GIGS = [
  {
    id: "gig-kurier-vecher",
    employer: "polka",
    title: "Курьер на вечер по центру",
    pay: 2500,
    payType: "shift",
    format: "offline",
    place: "Хамовники",
    dayOffset: 0,
    start: "18:00",
    end: "23:00",
    hours: 5,
    urgent: true,
    noExperience: true,
    sameDayPay: true,
    autoCloseOnReply: true,
    tags: ["Курьер", "Пешком", "Без опыта"],
    summary: "Пять часов пеших доставок по Хамовникам и Остоженке, оплата на руки после смены.",
    description:
      "Развозим заказы из даркстора в радиусе двух километров: продукты, готовая еда, иногда цветы. Маршруты собирает приложение, заказы выдаёт администратор смены. Термосумку и телефон с приложением выдаём на месте.",
    requirements: [
      "18 лет и личный паспорт для договора",
      "Смартфон с интернетом и навигатором",
      "Готовность пройти 8–10 км за смену",
    ],
    schedule: "Сегодня, 18:00–23:00. Выход в 17:40 на сбор и инструктаж, 20 минут.",
    contact: { name: "Анна, администратор смены", phone: "+7 495 120-45-18", note: "Звонки с 10:00 до 21:00" },
    publishedAgo: 120,
  },
  {
    id: "gig-nochnaya-vylozhka",
    employer: "voskhod",
    title: "Выкладка товара в зале, ночная смена",
    pay: 3200,
    payType: "shift",
    format: "offline",
    place: "Лефортово",
    dayOffset: 0,
    start: "22:00",
    end: "06:00",
    hours: 8,
    urgent: true,
    noExperience: true,
    sameDayPay: true,
    tags: ["Склад", "Ночная смена", "Без опыта"],
    summary: "Ночная выкладка на полки, наставник рядом, оплата в конце смены.",
    description:
      "Ставим товар на полки по плану выкладки: консервы, бакалея, бытовая химия. Работа в паре с наставником, тяжёлые коробки поднимаем вдвоём. Перерыв 40 минут в 01:30.",
    requirements: [
      "18 лет и старше",
      "Медицинская книжка не нужна на первую смену",
      "Готовность к физической работе",
    ],
    schedule: "Сегодня, 22:00–06:00. Вход через служебные ворота со стороны двора.",
    contact: { name: "Сергей, старший смены", phone: "+7 495 774-11-02", note: "Лучше писать в Telegram: @voskhod_shift" },
    publishedAgo: 40,
  },
  {
    id: "gig-sborka-zakazov",
    employer: "polka",
    title: "Сборка заказов на складе",
    pay: 420,
    payType: "hour",
    format: "offline",
    place: "Сокол",
    dayOffset: 1,
    start: "09:00",
    end: "15:00",
    hours: 6,
    urgent: false,
    noExperience: true,
    sameDayPay: true,
    tags: ["Склад", "Дневная смена", "Без опыта"],
    summary: "Собираем заказы по терминалу, шесть часов, оплата в день смены.",
    description:
      "Собираем заказы по терминалу: сканер показывает ячейку и количество, всё лежит рядом. Норма — 30 заказов за смену, после первой недели обычно выходят на 45. Тёплый склад, есть кухня и чай.",
    requirements: ["18 лет", "Внимательность к срокам годности", "Опыт не нужен, обучаем за 20 минут"],
    schedule: "Завтра, 09:00–15:00. Возможны смены 15:00–21:00 по договорённости.",
    contact: { name: "Илья, руководитель склада", phone: "+7 495 120-45-22", note: "Отвечаем в течение часа" },
    publishedAgo: 180,
  },
  {
    id: "gig-oficiant-banket",
    employer: "mesto",
    title: "Официант на банкет",
    pay: 2800,
    payType: "shift",
    format: "offline",
    place: "Арбат",
    dayOffset: 3,
    start: "16:00",
    end: "23:00",
    hours: 7,
    urgent: false,
    noExperience: false,
    sameDayPay: false,
    tags: ["Общепит", "Банкет", "Опыт от 6 месяцев"],
    summary: "Свадебный банкет на 90 гостей, форма и чаевые, оплата в течение трёх дней.",
    description:
      "Банкет на 90 гостей в лофте на Арбате. Работаем по зонам, за каждым официантом 12–15 гостей. Нужен опыт работы с подносом и понимание порядка подачи блюд. Форму (рубашка, жилет) выдаём на месте.",
    requirements: ["Опыт в общепите от полугода", "Медицинская книжка", "Опрятный вид, знание сервиса"],
    schedule: "Пятница, 16:00–23:00. Сбор в 15:30 на бриф с метрдотелем.",
    contact: { name: "Марина, координатор банкетов", phone: "+7 495 662-30-90", note: "Пришлите фото и опыт в ответе" },
    publishedAgo: 1560,
  },
  {
    id: "gig-foto-tovarov",
    employer: "svet",
    title: "Фотограф товаров для маркетплейса",
    pay: 1200,
    payType: "task",
    format: "remote",
    place: "Удалённо",
    dayOffset: 1,
    start: "10:00",
    end: "18:00",
    hours: 3,
    urgent: false,
    noExperience: true,
    sameDayPay: false,
    autoCloseOnReply: true,
    tags: ["Фото", "Удалённо", "Своя техника"],
    summary: "25 карточек керамики на белом фоне, снимаем у себя, дедлайн — два дня.",
    description:
      "Нужно снять 25 позиций керамики: три ракурса каждой, белый фон, мягкий свет, лёгкая цветокоррекция. Своя камера или хороший телефон, лайтбокс не обязателен — подойдёт окно и белый лист. Присылаем список товаров и примеры кадров.",
    requirements: [
      "Портфолио предметной съёмки (5–10 кадров)",
      "Свет и ровный фон без теней",
      "Срок сдачи — 48 часов после получения товара",
    ],
    schedule: "Задача на 2 дня, сдать до 19:00 второго дня. Объём — 75 кадров + 25 финальных.",
    contact: { name: "Ольга, маркетплейс-менеджер", phone: "+7 495 903-77-14", note: "Пишите в Telegram: @teply_svet" },
    publishedAgo: 300,
  },
  {
    id: "gig-vygul-sobak",
    employer: "hvostik",
    title: "Выгул собак утренним маршрутом",
    pay: 450,
    payType: "hour",
    format: "offline",
    place: "Пресня",
    dayOffset: 0,
    start: "07:30",
    end: "09:30",
    hours: 2,
    urgent: false,
    noExperience: true,
    sameDayPay: true,
    autoCloseOnReply: true,
    tags: ["Питомцы", "Утро", "Без опыта"],
    summary: "Два часа прогулок по Патриаршим прудам, три собаки, оплата в тот же день.",
    description:
      "Утром ведём трёх спокойных собак по привычному маршруту у Патриарших. Клиенты постоянные, все с поводками и намордниками по желанию хозяев. Приложение показывает маршрут и время, заканчиваем прогулку у подъезда.",
    requirements: ["18 лет", "Опыт с собаками крупных пород желателен", "Пунктуальность: окно 10 минут"],
    schedule: "Сегодня, 07:30–09:30. Далее — по будням, если понравится.",
    contact: { name: "Дарья, координатор", phone: "+7 495 331-09-51", note: "Отвечаем с 08:00" },
    publishedAgo: 1560,
  },
  {
    id: "gig-pomosch-na-kuhne",
    employer: "ugol",
    title: "Помощь на кухне, ужинная смена",
    pay: 2400,
    payType: "shift",
    format: "offline",
    place: "Павелецкая",
    dayOffset: 0,
    start: "17:00",
    end: "23:00",
    hours: 6,
    urgent: true,
    noExperience: false,
    sameDayPay: true,
    tags: ["Кухня", "Вечер", "Оплата в день смены"],
    summary: "Заготовки и мойка на ужин в бистро на 40 посадок, деньги в конце смены.",
    description:
      "Помогаем повару на ужине: нарезка овощей, заготовки соусов, мойка посуды, иногда сборка салатов по техкарте. Кухня небольшая, работаем втроём. Еда и чай за счёт заведения.",
    requirements: ["Опыт кухни от трёх месяцев", "Медицинская книжка", "Скорость: ужин с 18:00 до 22:00 — пик"],
    schedule: "Сегодня, 17:00–23:00. Возможен постоянный график 3/3.",
    contact: { name: "Тимур, шеф-повар", phone: "+7 495 235-61-07", note: "Звонить после 11:00" },
    publishedAgo: 60,
  },
  {
    id: "gig-nabor-teksta",
    employer: "stroka",
    title: "Набор текста и проверка контактов",
    pay: 500,
    payType: "task",
    format: "remote",
    place: "Удалённо",
    dayOffset: 0,
    start: "12:00",
    end: "20:00",
    hours: 2,
    urgent: false,
    noExperience: true,
    sameDayPay: true,
    autoCloseOnReply: true,
    tags: ["Удалённо", "Текст", "Без опыта"],
    summary: "Перенести 40 карточек компаний в таблицу и сверить телефоны, оплата вечером.",
    description:
      "Есть скан-каталог участников выставки — переносим 40 карточек в Google Таблицу: название, город, телефон, сайт. Телефоны сверяем с сайтами и отмечаем расхождения. Проверяем работу по первым пяти строкам.",
    requirements: [
      "Аккуратность и внимательность к цифрам",
      "Google Таблицы на базовом уровне",
      "Сдать до 20:00 сегодня",
    ],
    schedule: "Задача на сегодня, 2–3 часа. Оплата переводом после проверки.",
    contact: { name: "Кирилл, редактор", phone: "+7 495 448-12-33", note: "Пишите на почту, отвечаем в течение часа" },
    publishedAgo: 30,
  },
  {
    id: "gig-razgruzka-mebeli",
    employer: "forma",
    title: "Разгрузка мебели в шоуруме",
    pay: 2000,
    payType: "task",
    format: "offline",
    place: "Таганка",
    dayOffset: 1,
    start: "10:00",
    end: "13:00",
    hours: 3,
    urgent: true,
    noExperience: true,
    sameDayPay: true,
    tags: ["Грузчик", "Срочно", "Оплата в день"],
    summary: "Разгрузить две машины мебели, три часа, деньги сразу после разгрузки.",
    description:
      "Привозим новую коллекцию: диваны, стулья, столы в разобранном виде. Разгружаем вдвоём с кладовщиком, поднимаем на лифте на второй этаж. Перчатки и тележка есть, тяжёлые элементы — до 40 кг вдвоём.",
    requirements: ["18 лет", "Физическая форма", "Обувь с закрытым носом"],
    schedule: "Завтра, 10:00–13:00. Вход со стороны склада, домофон 12.",
    contact: { name: "Артём, кладовщик", phone: "+7 495 710-88-24", note: "Звонок или SMS" },
    publishedAgo: 120,
  },
  {
    id: "gig-promouter-vyhodnye",
    employer: "gorodu",
    title: "Промоутер на выходные",
    pay: 1800,
    payType: "shift",
    format: "offline",
    place: "Тверская",
    dayOffset: 4,
    start: "12:00",
    end: "18:00",
    hours: 6,
    urgent: false,
    noExperience: true,
    sameDayPay: true,
    tags: ["Промо", "Выходные", "Без опыта"],
    summary: "Раздача листовок у метро и консультация прохожих, два дня по шесть часов.",
    description:
      "Промо городского фестиваля: раздаём флаеры и рассказываем о площадках у выхода из метро. Стойка и материалы на месте, координатор на связи. Нужна улыбка и громкий голос — остальное покажем.",
    requirements: ["18 лет", "Активная речь", "Работа на улице в любую погоду"],
    schedule: "Суббота и воскресенье, 12:00–18:00. Оплата после каждой смены.",
    contact: { name: "Полина, координатор промо", phone: "+7 495 517-62-40", note: "Telegram: @gorodu_promo" },
    publishedAgo: 1560,
  },
  {
    id: "gig-uborka-posle-remonta",
    employer: "chisto",
    title: "Уборка квартиры после ремонта",
    pay: 3500,
    payType: "task",
    format: "offline",
    place: "Басманный",
    dayOffset: 2,
    start: "09:00",
    end: "14:00",
    hours: 5,
    urgent: false,
    noExperience: false,
    sameDayPay: true,
    tags: ["Клининг", "Опыт", "Оплата в день"],
    summary: "Квартира 78 м² после ремонта, бригада из трёх человек, деньги на месте.",
    description:
      "Убираем пыль после ремонта: мытьё окон, полов, санузлов, удаление следов краски и затирки. Химия и инвентарь наши, приезжаем к 09:00. Бригада из трёх человек, каждый отвечает за свою зону.",
    requirements: [
      "Опыт генеральной уборки",
      "Знание средств для разных поверхностей",
      "Медицинская книжка приветствуется",
    ],
    schedule: "Четверг, 09:00–14:00. Адрес уточняем после подтверждения.",
    contact: { name: "Елена, менеджер", phone: "+7 495 640-27-81", note: "Звонки 09:00–20:00" },
    publishedAgo: 180,
  },
  {
    id: "gig-verstka-teksta",
    employer: "versta",
    title: "Вёрстка текста в админке сайта",
    pay: 1500,
    payType: "task",
    format: "remote",
    place: "Удалённо",
    dayOffset: 3,
    start: "10:00",
    end: "19:00",
    hours: 4,
    urgent: false,
    noExperience: false,
    sameDayPay: false,
    autoCloseOnReply: true,
    tags: ["Удалённо", "Вёрстка", "Опыт"],
    summary: "Перенести 12 статей в CMS с заголовками и картинками, дедлайн — два дня.",
    description:
      "Есть 12 текстов в Google Docs и макеты в Figma. Нужно собрать страницы в админке: заголовки, лид, подзаголовки, списки, картинки с alt. Проверяем на мобильном виде. Оплата по счёту или на карту после приёмки.",
    requirements: ["Опыт работы с CMS (любой)", "Понимание структуры заголовков h2/h3", "Базовые навыки Figma"],
    schedule: "Задача на два дня, сдать до 19:00 второго дня. Созвон 15 минут в начале.",
    contact: { name: "Ирина, продюсер", phone: "+7 495 388-54-19", note: "Пишите в Telegram: @versta_studio" },
    publishedAgo: 360,
  },
  {
    id: "gig-barista-utro",
    employer: "poltory",
    title: "Бариста на утреннюю смену",
    pay: 2200,
    payType: "shift",
    format: "offline",
    place: "Пречистенка",
    dayOffset: 1,
    start: "07:30",
    end: "14:00",
    hours: 6.5,
    urgent: false,
    noExperience: false,
    sameDayPay: true,
    tags: ["Кофе", "Утро", "Опыт от года"],
    summary: "Утренний поток в кофейне на 20 посадок, чаевые остаются вам.",
    description:
      "Открываем точку в 07:30: настройка помола, две группы, витрина с выпечкой. Утренний поток — около 80 напитков до 11:00. Работаем вдвоём с кассиром. Чаевые делим пополам в конце смены.",
    requirements: ["Опыт бариста от года", "Уверенная работа на рожковой машине", "Медицинская книжка"],
    schedule: "Завтра, 07:30–14:00. Возможны подмены по будням.",
    contact: { name: "Матвей, управляющий", phone: "+7 495 212-70-46", note: "Пришлите фото латте-арта" },
    publishedAgo: 1560,
  },
  {
    id: "gig-velokurier-den",
    employer: "ryadom",
    title: "Велокурьер на день",
    pay: 600,
    payType: "hour",
    format: "offline",
    place: "Сокольники",
    dayOffset: 0,
    start: "11:00",
    end: "20:00",
    hours: 9,
    urgent: true,
    noExperience: true,
    sameDayPay: true,
    tags: ["Курьер", "Велосипед", "Срочно"],
    summary: "Девять часов доставок на своём велосипеде, бонус за 20 заказов — 800 ₽.",
    description:
      "Доставляем еду и документы в радиусе трёх километров от Сокольников. Заказы приходят в приложение, поддержка на связи. Свой велосипед или самокат, шлем обязателен. При 20 заказах за день — бонус 800 ₽.",
    requirements: ["18 лет", "Свой велосипед или электросамокат", "Смартфон с навигатором"],
    schedule: "Сегодня, 11:00–20:00. Старт на точке у метро, 15 минут на подключение.",
    contact: { name: "Дмитрий, диспетчер", phone: "+7 495 909-14-63", note: "Отвечаем в приложении и по телефону" },
    publishedAgo: 15,
  },
  {
    id: "gig-pomoschnik-na-semkah",
    employer: "kadr",
    title: "Помощник на съёмочной площадке",
    pay: 2600,
    payType: "shift",
    format: "offline",
    place: "Даниловский",
    dayOffset: 5,
    start: "08:00",
    end: "19:00",
    hours: 11,
    urgent: false,
    noExperience: true,
    sameDayPay: false,
    tags: ["Съёмки", "Смена 11 часов", "Без опыта"],
    summary: "Одиннадцать часов на площадке рекламного ролика: реквизит, свет, обеды.",
    description:
      "Помогаем на съёмках рекламного ролика: носим реквизит, держим светоотражатели, следим за порядком в зоне кадра. Длинный день с двумя перерывами, питание на площадке. Для новичков это хороший вход в продакшн.",
    requirements: ["18 лет", "Выносливость, 11 часов на ногах", "Тишина во время дублей"],
    schedule: "Понедельник, 08:00–19:00. Адрес — павильон на Дербеневской.",
    contact: { name: "Вера, второй режиссёр", phone: "+7 495 275-39-08", note: "Пишите в Telegram: @kadr_za_kadrom" },
    publishedAgo: 1560,
  },
  {
    id: "gig-vyezd-svetlogorsk",
    employer: "baltika",
    title: "Помощник на выездной смене в Светлогорске",
    pay: 2800,
    payType: "shift",
    format: "offline",
    place: "Центральный район",
    area: "Калининградская область",
    city: "Светлогорск",
    dayOffset: 2,
    start: "09:00",
    end: "17:00",
    hours: 8,
    urgent: false,
    noExperience: true,
    sameDayPay: true,
    tags: ["Выездная смена", "Без опыта", "Транспорт"],
    summary: "Помочь с подготовкой площадки, трансфер из Калининграда и обед включены.",
    description:
      "Нужны два помощника на подготовку площадки в Светлогорске: перенести лёгкий инвентарь, расставить столы и проверить оборудование. Забираем команду у Южного вокзала в Калининграде, обед и обратный трансфер включены.",
    requirements: ["Пунктуальность", "Готовность к выезду"],
    schedule: "Через два дня, 09:00–17:00. Сбор у Южного вокзала в Калининграде.",
    contact: { name: "Ирина, координатор", phone: "+7 4012 00-00-00", note: "Подтвердите участие накануне" },
    publishedAgo: 90,
  },
];

/** Закрытые смены из прошлого: на них есть подтверждённые выплаты, из них считается репутация. */
const HISTORY = [
  {
    id: "gig-hist-polka",
    employer: "polka",
    title: "Ночная приёмка товара",
    pay: 2900,
    payType: "shift",
    place: "Сокол",
    dayOffset: -6,
    start: "22:00",
    end: "06:00",
    hours: 8,
    workers: ["maria@demo.ru", "igor@demo.ru", "pavel@demo.ru"],
  },
  {
    id: "gig-hist-voskhod",
    employer: "voskhod",
    title: "Выкладка в зале, выходная смена",
    pay: 3100,
    payType: "shift",
    place: "Лефортово",
    dayOffset: -9,
    start: "10:00",
    end: "18:00",
    hours: 8,
    workers: ["sofia@demo.ru", "denis@demo.ru"],
  },
  {
    id: "gig-hist-ugol",
    employer: "ugol",
    title: "Заготовки на ужин",
    pay: 2300,
    payType: "shift",
    place: "Павелецкая",
    dayOffset: -4,
    start: "17:00",
    end: "23:00",
    hours: 6,
    workers: ["kate@demo.ru"],
  },
  {
    id: "gig-hist-hvostik",
    employer: "hvostik",
    title: "Выгул собак в выходные",
    pay: 900,
    payType: "task",
    place: "Пресня",
    dayOffset: -12,
    start: "08:00",
    end: "10:00",
    hours: 2,
    workers: ["anna@demo.ru"],
  },
  {
    id: "gig-hist-forma",
    employer: "forma",
    title: "Сборка стеллажей в шоуруме",
    pay: 2400,
    payType: "task",
    place: "Таганка",
    dayOffset: -15,
    start: "10:00",
    end: "14:00",
    hours: 4,
    workers: ["roma@demo.ru"],
  },
  {
    id: "gig-hist-poltory",
    employer: "poltory",
    title: "Подмена бариста на выходных",
    pay: 2100,
    payType: "shift",
    place: "Пречистенка",
    dayOffset: -20,
    start: "08:00",
    end: "14:00",
    hours: 6,
    workers: ["yulia@demo.ru"],
  },
];

function insertUser(db, { name, login, role, city = "Москва", verified = 0, age = 30 }) {
  const info = db
    .prepare(
      `INSERT INTO users (name, login, password_hash, role, city, created_at, verified)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(name, login, hashPassword(DEMO_PASSWORD), role, city, daysAgo(age), verified);
  return Number(info.lastInsertRowid);
}

function insertGig(db, employerId, gig, { status = "open", publishedAgo = 120 } = {}) {
  db.prepare(
    `INSERT INTO gigs (id, employer_id, title, pay_amount, pay_unit, format, place, city,
       starts_at, start_time, end_time, hours, schedule, summary, description, requirements, tags,
       urgent, no_experience, same_day_pay, auto_close_on_reply, status,
       contact_name, contact_phone, contact_note, created_at, area, people_needed,
       payment_terms, transport_conditions, access_conditions, category, workers_needed)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    gig.id,
    employerId,
    gig.title,
    gig.pay,
    gig.payType,
    gig.format ?? "offline",
    gig.place,
    gig.city ?? "Москва",
    startsAtFor(gig.dayOffset, gig.start),
    gig.start,
    gig.end,
    gig.hours,
    gig.schedule,
    gig.summary,
    gig.description,
    JSON.stringify(gig.requirements),
    JSON.stringify(gig.tags),
    gig.urgent ? 1 : 0,
    gig.noExperience ? 1 : 0,
    gig.sameDayPay ? 1 : 0,
    gig.autoCloseOnReply ? 1 : 0,
    status,
    gig.contact.name,
    gig.contact.phone,
    gig.contact.note,
    ago(publishedAgo),
    gig.area ?? "",
    gig.peopleNeeded ?? 1,
    gig.paymentTerms ?? "",
    gig.transportConditions ?? "",
    gig.accessConditions ?? "",
    categoryForGig(gig),
    gig.workersNeeded ?? gig.peopleNeeded ?? 1,
  );
}

export function isSeeded(db) {
  return db.prepare("SELECT COUNT(*) AS count FROM users").get().count > 0;
}

/**
 * Демо-данные: аккаунты, 16 открытых подработок, закрытые смены из прошлого
 * и подтверждённые выплаты, из которых складывается репутация работодателей.
 */
export function seedDemoData(db) {
  if (isSeeded(db)) return { seeded: false };

  transaction(db, () => {
    const employerIds = new Map();
    for (const employer of EMPLOYERS) {
      employerIds.set(
        employer.key,
        insertUser(db, {
          name: employer.name,
          login: employer.login,
          role: "employer",
          verified: employer.verified,
          age: employer.age,
        }),
      );
    }

    const workerIds = new Map();
    for (const worker of WORKERS) {
      workerIds.set(worker.login, insertUser(db, { name: worker.name, login: worker.login, role: "seeker", age: 90 }));
    }

    for (const gig of GIGS) {
      insertGig(db, employerIds.get(gig.employer), gig, { publishedAgo: gig.publishedAgo });
    }

    for (const entry of HISTORY) {
      const employerId = employerIds.get(entry.employer);
      insertGig(
        db,
        employerId,
        {
          ...entry,
          format: "offline",
          summary: entry.title,
          description: entry.title,
          requirements: [],
          tags: [],
          urgent: false,
          noExperience: false,
          sameDayPay: true,
          schedule: entry.title,
          contact: { name: entry.employer, phone: "", note: "" },
        },
        { status: "closed", publishedAgo: 60 * 24 * Math.abs(entry.dayOffset) },
      );
      for (const login of entry.workers) {
        const workerId = workerIds.get(login);
        const shiftEnd = new Date(
          new Date(startsAtFor(entry.dayOffset, entry.start)).getTime() + entry.hours * 60 * 60 * 1000,
        );
        const markedPaidAt = new Date(shiftEnd.getTime() + 60 * 60 * 1000).toISOString();
        const workerConfirmedAt = new Date(shiftEnd.getTime() + 2 * 60 * 60 * 1000).toISOString();
        db.prepare(
          `INSERT INTO applications (gig_id, worker_id, message, status, created_at)
           VALUES (?, ?, '', 'hired', ?)`,
        ).run(entry.id, workerId, daysAgo(Math.abs(entry.dayOffset) + 12));
        db.prepare(
          `INSERT INTO payouts (gig_id, employer_id, worker_id, amount, employer_marked_paid_at,
             worker_confirmed_at, status)
           VALUES (?, ?, ?, ?, ?, ?, 'confirmed_by_worker')`,
        ).run(
          entry.id,
          employerId,
          workerId,
          entry.pay,
          markedPaidAt,
          workerConfirmedAt,
        );
      }
    }
  });

  return { seeded: true };
}
