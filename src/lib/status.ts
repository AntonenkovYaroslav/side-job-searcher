import type { Gig } from "../types";

/** Набор закрыт: статус с сервера или автозакрытие после отклика. */
export function isGigClosed(gig: Pick<Gig, "closed" | "autoCloseOnReply">, responded: boolean): boolean {
  return gig.closed || (gig.autoCloseOnReply && responded);
}
