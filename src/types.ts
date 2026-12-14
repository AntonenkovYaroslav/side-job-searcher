export type PayType = "shift" | "hour" | "task";
export type WorkFormat = "offline" | "remote";
export type Role = "seeker" | "employer";
export type WorkCategory =
  | "loaders"
  | "handyman"
  | "construction"
  | "delivery"
  | "cleaning"
  | "other";
export type ApplicationStatus = "sent" | "hired" | "withdrawn";
export type PayoutStatus = "claimed_by_employer" | "confirmed_by_worker";

export const WORK_CATEGORY_LABEL: Record<WorkCategory, string> = {
  loaders: "Грузчики",
  handyman: "Разнорабочие",
  construction: "Стройка и ремонт",
  delivery: "Доставка и курьеры",
  cleaning: "Уборка",
  other: "Другое",
};

export interface User {
  id: number;
  name: string;
  login: string;
  role: Role;
  city: string;
  verified: boolean;
  createdAt: string;
}

export interface Employer {
  id: number;
  name: string;
  city: string;
  verified: boolean;
  /** Сколько уникальных исполнителей получили подтверждённую выплату. */
  confirmedPayouts: number;
  uniqueWorkersCount?: number;
  /** Сколько задач работодателя закрыто. */
  closedGigs: number;
  isNewAccount: boolean;
  repeatedPayouts?: number;
  quickPayouts?: number;
  selfPayouts?: number;
  reputationWarning?: boolean;
  createdAt: string;
}

export interface GigContact {
  name: string;
  phone: string;
  note: string;
}

export interface Application {
  id: number;
  status: ApplicationStatus;
  message: string;
  createdAt: string;
}

export interface Gig {
  id: string;
  title: string;
  employer: Employer;
  pay: number;
  payType: PayType;
  category: WorkCategory;
  format: WorkFormat;
  place: string;
  area: string;
  city: string;
  workersNeeded: number;
  peopleNeeded: number;
  paymentTerms: string;
  transportConditions: string;
  accessConditions: string;
  dayOffset: number;
  start: string;
  end: string;
  hours: number;
  urgent: boolean;
  noExperience: boolean;
  sameDayPay: boolean;
  autoCloseOnReply: boolean;
  closed: boolean;
  tags: string[];
  summary: string;
  description: string;
  requirements: string[];
  schedule: string;
  contact: GigContact;
  publishedAt: string;
  applicationsCount: number;
  responded: boolean;
  respondedAt: string | null;
  isOwner: boolean;
  myApplication: Application | null;
}

export interface Payout {
  id: number;
  amount: number;
  status: PayoutStatus;
  claimedAt: string | null;
  confirmedAt: string | null;
  tooFast: boolean;
}

/** Подработка в профиле: карточка компактнее полной. */
export interface ProfileGig {
  id: string;
  title: string;
  employer: string;
  pay: number;
  payType: PayType;
  category: WorkCategory;
  format: WorkFormat;
  place: string;
  area: string;
  city: string;
  workersNeeded: number;
  peopleNeeded: number;
  paymentTerms: string;
  transportConditions: string;
  accessConditions: string;
  dayOffset: number;
  start: string;
  end: string;
  hours: number;
  autoCloseOnReply: boolean;
  closed: boolean;
}

export interface SeekerApplication {
  id: number;
  status: ApplicationStatus;
  message: string;
  createdAt: string;
  payout: Payout | null;
  gig: ProfileGig;
}

export interface WorkerSummary {
  id: number;
  name: string;
  login: string;
  city: string;
  verified: boolean;
  createdAt: string;
}

export interface EmployerApplication {
  id: number;
  message: string;
  status: ApplicationStatus;
  createdAt: string;
  worker: WorkerSummary;
  payout: Payout | null;
}

export interface EmployerGig extends Gig {
  applications: EmployerApplication[];
}

export interface ProfileStats {
  responses?: number;
  earned?: number;
  confirmedPayouts: number;
  openGigs?: number;
  closedGigs?: number;
  applications?: number;
}

export interface SeekerProfile {
  user: User;
  stats: ProfileStats;
  applications: SeekerApplication[];
  gigs?: undefined;
}

export interface EmployerProfile {
  user: User;
  stats: ProfileStats;
  gigs: EmployerGig[];
  applications?: undefined;
}

export type Profile = SeekerProfile | EmployerProfile;

export const PAY_TYPE_LABEL: Record<PayType, string> = {
  shift: "за смену",
  hour: "за час",
  task: "за задачу",
};

export const FORMAT_LABEL: Record<WorkFormat, string> = {
  offline: "Офлайн",
  remote: "Удалённо",
};

export const ROLE_LABEL: Record<Role, string> = {
  seeker: "Ищу подработку",
  employer: "Ищу исполнителя",
};
