// Overlays and feedback (C8.3c, handoff C02): tooltip (an ink slip, 400 ms, neighbours instant),
// popover and dialog (surface, 1 px ink frame, 8 px corner marks instead of a shadow; the dialog
// over a scrim), toast (a printed slip, bottom left, 4 s, an optional action) and banner (a ruled
// note: info i, warn !, error × with a madder top rule, uncertain framed in dots on all sides).
// Focus trapping, restoring, Escape and announcements come from Base UI (ADR-0028). Each frame
// is also exported on its own so the lab can show every state without opening a portal.
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { Toast } from "@base-ui/react/toast";
import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import {
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import { TOAST_MS, TOOLTIP_DELAY_MS } from "../../motion/timing";
import { Button } from "./Button";
import { grammarClass } from "./Evidence";
import { Icon } from "./Icon";

/** The registration marks that replace shadows on raised surfaces. */
export function Corners() {
  return (
    <>
      <i className="corner corner-tl" aria-hidden="true" />
      <i className="corner corner-tr" aria-hidden="true" />
      <i className="corner corner-bl" aria-hidden="true" />
      <i className="corner corner-br" aria-hidden="true" />
    </>
  );
}

/* ---------- Tooltip ---------- */

/** Groups tooltips: the first waits 400 ms, neighbours then open at once. */
export function TooltipGroup({ children }: { children: ReactNode }) {
  return <BaseTooltip.Provider delay={TOOLTIP_DELAY_MS}>{children}</BaseTooltip.Provider>;
}

export function Tooltip({ label, children }: { label: string; children: ReactElement }) {
  return (
    <BaseTooltip.Root>
      <BaseTooltip.Trigger render={children} />
      <BaseTooltip.Portal>
        {/* Offsets are px numbers for Floating UI: --sp-3 (6 px) and --sp-4 (8 px). */}
        <BaseTooltip.Positioner sideOffset={6}>
          <BaseTooltip.Popup className="tip">{label}</BaseTooltip.Popup>
        </BaseTooltip.Positioner>
      </BaseTooltip.Portal>
    </BaseTooltip.Root>
  );
}

/** The tooltip slip on its own (lab). */
export function TooltipSlip({ children }: { children: ReactNode }) {
  return <span className="tip">{children}</span>;
}

/* ---------- Popover ---------- */

export function PopoverFrame({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <>
      <Corners />
      <p className="surface-title">{title}</p>
      {children}
    </>
  );
}

export function Popover({
  trigger,
  title,
  children,
  open,
  onOpenChange,
  align = "start",
}: {
  trigger: ReactElement;
  title: string;
  children: ReactNode;
  /** Controlled open state (the Key's Ctrl L), with its change handler. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  align?: "start" | "end";
}) {
  return (
    <BasePopover.Root
      {...(open === undefined ? {} : { open })}
      onOpenChange={(o) => onOpenChange?.(o)}
    >
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align={align}>
          <BasePopover.Popup className="pop raised">
            <Corners />
            <BasePopover.Title className="surface-title">{title}</BasePopover.Title>
            {children}
          </BasePopover.Popup>
        </BasePopover.Positioner>
      </BasePopover.Portal>
    </BasePopover.Root>
  );
}

/* ---------- Dialog ---------- */

interface DialogParts {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer: ReactNode;
}

/** The dialog's inside: header with title and close, body, footer with actions. */
function DialogBody({
  title,
  description,
  children,
  footer,
  close,
}: DialogParts & { close: ReactNode }) {
  return (
    <>
      <Corners />
      <header className="dialog-head">
        {title}
        {close}
      </header>
      <div className="dialog-body">
        {description}
        {children}
      </div>
      <footer className="dialog-foot">{footer}</footer>
    </>
  );
}

export function Dialog({
  trigger,
  title,
  description,
  children,
  footer,
  open,
  onOpenChange,
  finalFocus,
  wide = false,
}: DialogParts & {
  trigger?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Where focus goes on close when there is no trigger (the control that opened it). */
  finalFocus?: RefObject<HTMLElement | null>;
  /** The export dialog's width (S04a) instead of the default. */
  wide?: boolean;
}) {
  return (
    <BaseDialog.Root
      {...(open === undefined ? {} : { open })}
      onOpenChange={(o) => onOpenChange?.(o)}
    >
      {trigger !== undefined && <BaseDialog.Trigger render={trigger} />}
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="scrim" />
        <BaseDialog.Popup
          className={wide ? "dialog dialog-wide raised" : "dialog raised"}
          {...(finalFocus === undefined ? {} : { finalFocus })}
        >
          <DialogBody
            title={<BaseDialog.Title className="dialog-title">{title}</BaseDialog.Title>}
            description={
              description === undefined ? undefined : (
                <BaseDialog.Description className="dialog-desc">
                  {description}
                </BaseDialog.Description>
              )
            }
            footer={footer}
            close={
              <BaseDialog.Close
                render={<Button variant="ghost" icon size="sm" aria-label="Close" />}
              >
                <Icon name="close" />
              </BaseDialog.Close>
            }
          >
            {children}
          </DialogBody>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

/** A dialog frame without the portal (lab). */
export function DialogFrame(parts: DialogParts) {
  return (
    <div className="dialog raised" role="group" aria-label="dialog sample">
      <DialogBody
        {...parts}
        title={<p className="dialog-title">{parts.title}</p>}
        description={
          parts.description === undefined ? undefined : (
            <p className="dialog-desc">{parts.description}</p>
          )
        }
        close={
          <Button variant="ghost" icon size="sm" aria-label="Close">
            <Icon name="close" />
          </Button>
        }
      />
    </div>
  );
}

/* ---------- Toast ---------- */

/** Subscribes to the desktop window's focus; returns the unsubscribe (HostWindow.onFocusChanged). */
export type FocusSignal = (handler: (focused: boolean) => void) => () => void;

/** The toast region: bottom left, at most three, 4 s each, paused on hover, focus and while the
 *  page is not focused (Base UI pauses on window blur). `windowFocus` adds the desktop window's
 *  own focus: a minimised WebView2 can still report the page focused (C8.3c desktop check). */
export function Toaster({
  children,
  windowFocus,
}: {
  children: ReactNode;
  windowFocus?: FocusSignal | undefined;
}) {
  return (
    <Toast.Provider timeout={TOAST_MS} limit={3}>
      {windowFocus !== undefined && <HoldWhileUnfocused subscribe={windowFocus} />}
      {children}
      <Toast.Portal>
        <Toast.Viewport className="toast-viewport">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
}

/**
 * While the window is unfocused every toast's timer is stopped (timeout 0, Base UI's public
 * update); on focus each gets its own timeout back and runs it in full, so no toast leaves
 * unseen. Base UI 1.9 has no public pause, hence the update.
 */
function HoldWhileUnfocused({ subscribe }: { subscribe: FocusSignal }) {
  const { toasts, update } = Toast.useToastManager();
  const [focused, setFocused] = useState(true);
  /** Toasts held here, with the timeout each had (undefined: the provider default). */
  const held = useRef(new Map<string, number | undefined>());
  useEffect(() => subscribe(setFocused), [subscribe]);
  useEffect(() => {
    if (!focused) {
      for (const t of toasts) {
        if (held.current.has(t.id) || t.timeout === 0 || t.transitionStatus === "ending") continue;
        held.current.set(t.id, t.timeout);
        update(t.id, { timeout: 0 });
      }
      return;
    }
    const live = new Set(toasts.map((t) => t.id));
    for (const [id, timeout] of held.current) {
      if (live.has(id)) update(id, { timeout: timeout ?? TOAST_MS });
    }
    held.current.clear();
  }, [focused, toasts, update]);
  return null;
}

function ToastList() {
  const { toasts } = Toast.useToastManager();
  return toasts.map((t) => (
    <Toast.Root key={t.id} toast={t} className="toast">
      <Toast.Content className="toast-content">
        <Toast.Title className="toast-title" />
        <Toast.Description className="toast-desc" />
        {t.actionProps !== undefined && <Toast.Action className="btn btn-secondary btn-sm" />}
        <Toast.Close className="btn btn-ghost btn-icon btn-sm" aria-label="Dismiss">
          <Icon name="close" />
        </Toast.Close>
      </Toast.Content>
    </Toast.Root>
  ));
}

/** Show a toast from inside a Toaster. */
export const useToast = Toast.useToastManager;

/** A toast slip on its own (lab). */
export function ToastSlip({ title, action }: { title: ReactNode; action?: string }) {
  return (
    <div className="toast">
      <div className="toast-content">
        <span className="toast-title">{title}</span>
        {action !== undefined && <Button size="sm">{action}</Button>}
        <Button variant="ghost" icon size="sm" aria-label="Dismiss">
          <Icon name="close" />
        </Button>
      </div>
    </div>
  );
}

/* ---------- Banner ---------- */

export type BannerKind = "info" | "warn" | "error" | "uncertain";
const GLYPH: Record<BannerKind, string> = { info: "i", warn: "!", error: "×", uncertain: "?" };
const KIND_WORD: Record<BannerKind, string> = {
  info: "Note",
  warn: "Warning",
  error: "Error",
  uncertain: "Uncertain",
};

/** A ruled note, never an alert box. Errors are announced (role alert); others are status. */
export function Banner({ kind, children }: { kind: BannerKind; children: ReactNode }) {
  return (
    <div
      // Uncertain is framed on all four sides in dots (C02, CRITIQUE-0), drawn by the grammar.
      className={kind === "uncertain" ? `banner ${grammarClass("Uncertain", "frame")}` : "banner"}
      data-kind={kind}
      role={kind === "error" ? "alert" : "status"}
    >
      <span className="banner-glyph" aria-hidden="true">
        {GLYPH[kind]}
      </span>
      <span className="banner-text">
        <span className="visually-hidden">{KIND_WORD[kind]}: </span>
        {children}
      </span>
    </div>
  );
}
