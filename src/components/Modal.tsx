import { useEffect, useId, useRef, type ReactNode } from "react";
import { CloseIcon } from "./icons";

type ModalProps = {
  title: string;
  eyebrow?: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  size?: "md" | "lg";
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type LockedElement = { element: Element; ariaHidden: string | null; inert: boolean };

let lockDepth = 0;
let lockedElements: LockedElement[] = [];

function lockBackground(host: HTMLElement | null) {
  lockDepth += 1;
  const parent = host?.parentElement;
  if (lockDepth > 1 || !parent) return;
  lockedElements = Array.from(parent.children)
    .filter((element) => element !== host)
    .map((element) => ({
      element,
      ariaHidden: element.getAttribute("aria-hidden"),
      inert: element.hasAttribute("inert"),
    }));
  for (const { element } of lockedElements) {
    element.setAttribute("aria-hidden", "true");
    element.setAttribute("inert", "");
  }
}

function unlockBackground() {
  lockDepth = Math.max(0, lockDepth - 1);
  if (lockDepth > 0) return;
  for (const { element, ariaHidden, inert } of lockedElements) {
    if (ariaHidden === null) element.removeAttribute("aria-hidden");
    else element.setAttribute("aria-hidden", ariaHidden);
    if (!inert) element.removeAttribute("inert");
  }
  lockedElements = [];
}

export function Modal({ title, eyebrow, onClose, children, footer, size = "lg" }: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    lockBackground(hostRef.current);

    const panel = panelRef.current;
    const focusables = () =>
      Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter(
        (element) => element.offsetParent !== null,
      );

    const initial = panel?.querySelector<HTMLElement>("[data-autofocus]") ?? focusables()[0] ?? panel;
    window.requestAnimationFrame(() => initial?.focus());

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !panel) return;
      const items = focusables();
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && (active === first || !panel.contains(active))) {
        event.preventDefault();
        last.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      unlockBackground();
      previousFocus?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div ref={hostRef} className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="anim-fade absolute inset-0 bg-ink/45" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`anim-sheet relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-panel bg-surface shadow-lift outline-none sm:anim-panel sm:max-h-[88dvh] sm:rounded-panel ${
          size === "lg" ? "sm:max-w-2xl" : "sm:max-w-lg"
        }`}
      >
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 pb-4 pt-4 sm:px-6 sm:pt-5">
          <div className="min-w-0">
            {eyebrow ? (
              <p className="text-2xs font-semibold uppercase tracking-[0.14em] text-muted">{eyebrow}</p>
            ) : null}
            <h2 id={titleId} className="mt-1 text-xl font-semibold tracking-[-0.01em] text-ink">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно"
            className="-mr-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-tile text-muted transition-colors hover:bg-sunken hover:text-ink active:bg-line"
          >
            <CloseIcon size={20} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-5 sm:px-6">{children}</div>
        {footer ? <div className="border-t border-line bg-canvas/70 px-5 py-4 sm:px-6">{footer}</div> : null}
      </div>
    </div>
  );
}
