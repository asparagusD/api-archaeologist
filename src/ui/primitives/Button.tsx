// Button (C8.3b, handoff C01/D01): primary (one per view), secondary, ghost and icon, 28 px (small
// 24). 1 px border, 2 px radius, dark-theme 1 px top inner highlight, a 1 px pressed shift with
// the border turning ink, the solid accent focus ring with its offset, disabled by contrast only.
// Loading keeps the label and puts a small progress block beside it in a slot that is always
// reserved when the button can load, so the width never changes. The block shows real progress
// when given numbers and stays empty otherwise (evidence-integrity rule 9: nothing simulated).
import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { Progress } from "./Progress";

export type ButtonVariant = "primary" | "secondary" | "ghost";

interface Props extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> {
  variant?: ButtonVariant;
  size?: "md" | "sm";
  /** Icon-only: square, needs an aria-label. */
  icon?: boolean;
  /** undefined: cannot load; false: idle but reserves the slot; true or {value,max}: loading. */
  loading?: boolean | { value: number; max: number };
  type?: "button" | "submit";
  children?: ReactNode;
  /** React 19 passes refs as props; it reaches the <button> through `rest`. */
  ref?: Ref<HTMLButtonElement>;
}

export function Button({
  variant = "secondary",
  size = "md",
  icon = false,
  loading,
  type = "button",
  className,
  children,
  disabled,
  ...rest
}: Props) {
  const busy = loading === true || typeof loading === "object";
  const classes = ["btn", `btn-${variant}`, size === "sm" ? "btn-sm" : "", icon ? "btn-icon" : ""]
    .filter(Boolean)
    .join(" ");
  return (
    <button
      type={type}
      className={className === undefined ? classes : `${classes} ${className}`}
      disabled={disabled}
      aria-busy={busy || undefined}
      data-loading={busy || undefined}
      {...rest}
    >
      <span className="btn-label">{children}</span>
      {loading !== undefined && (
        <span className="btn-load" aria-hidden="true" data-on={busy || undefined}>
          {typeof loading === "object" ? (
            <Progress value={loading.value} max={loading.max} label="" mini />
          ) : (
            <span className="progress progress-mini" />
          )}
        </span>
      )}
    </button>
  );
}

/** A keyboard hint, such as Ctrl K, inside a button or a field. */
export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}
