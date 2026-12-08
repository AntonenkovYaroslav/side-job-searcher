/**
 * Исторический модуль с типами и подписями. Данные подработок теперь живут
 * на сервере (server/seed.mjs) и приходят из /api/gigs.
 */
export {
  FORMAT_LABEL,
  PAY_TYPE_LABEL,
  type Gig,
  type GigContact,
  type PayType,
  type WorkFormat,
} from "../types";
