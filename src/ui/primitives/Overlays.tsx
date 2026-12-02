// Overlays and feedback (C8.3c, handoff C02): tooltip (an ink slip, 400 ms, neighbours instant),
// popover and dialog (surface, 1 px ink frame, 8 px corner marks instead of a shadow; the dialog
// over a scrim), toast (a printed slip, bottom left, 4 s, an optional action) and banner (a ruled
// note: info i, warn !, error × with a madder top rule, uncertain with a dotted top edge).
// Focus trapping, restoring, Escape and announcements come from Base UI (ADR-0028). Each frame
// is also exported on its own so the lab can show every state without opening a portal.
import { Dialog as BaseDialog } from "@base-ui/react/dialog";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { Toast } from "@base-ui/react/toast";
import { Tooltip as BaseTooltip } from "@base-ui/react/tooltip";
import type { ReactElement, ReactNode } from "react";
import { TOAST_MS, TOOLTIP_DELAY_MS } from "../../motion/timing";
import { Button } from "./Button";
import { EvidenceRule } from "./Evidence";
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
}: {
  trigger: ReactElement;
  title: string;
  children: ReactNode;
}) {
  return (
    <BasePopover.Root>
      <BasePopover.Trigger render={trigger} />
      <BasePopover.Portal>
        <BasePopover.Positioner sideOffset={8} align="start">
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
}: DialogParts & {
  trigger?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  return (
    <BaseDialog.Root
      {...(open === undefined ? {} : { open })}
      onOpenChange={(o) => onOpenChange?.(o)}
    >
      {trigger !== undefined && <BaseDialog.Trigger render={trigger} />}
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="scrim" />
        <BaseDialog.Popup className="dialog raised">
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

/** The toast region: bottom left, at most three, 4 s each, paused on hover, focus and while the
 *  window is not focused (Base UI pauses on window blur). */
export function Toaster({ children }: { children: ReactNode }) {
  return (
    <Toast.Provider timeout={TOAST_MS} limit={3}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="toast-viewport">
          <ToastList />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  );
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
    <div className="banner" data-kind={kind} role={kind === "error" ? "alert" : "status"}>
      {kind === "uncertain" && <EvidenceRule level="Uncertain" length="full" />}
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
