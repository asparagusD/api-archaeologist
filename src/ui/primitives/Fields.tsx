// Fields and selection controls (C8.3b, handoff C01): search field with its keyboard hint,
// checkbox (on, off, mixed), switch, segmented control and numbered tabs. Behaviour and ARIA come
// from Base UI (ADR-0028); every visual is ours, from tokens. The checkbox, switch, segmented
// control and tabs change local state instantly, so they have no loading state; the search field
// has one, for searches the worker answers (ARCHITECTURE: search beyond the row cap).
import { DURATION } from "../../motion/tokens";
import { Checkbox as BaseCheckbox } from "@base-ui/react/checkbox";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { Switch as BaseSwitch } from "@base-ui/react/switch";
import { Tabs as BaseTabs } from "@base-ui/react/tabs";
import { useEffect, useState, type InputHTMLAttributes, type ReactNode, type Ref } from "react";
import { Kbd } from "./Button";

interface SearchProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "size"> {
  /** Accessible name (also the placeholder when none is given). */
  label: string;
  /** Shortcut shown inside the field, for example "Ctrl K". */
  hint?: string;
  busy?: boolean;
  /** Lab only: force a visual state on the field. */
  "data-force"?: string | undefined;
  /** React 19 passes refs as props; it reaches the <input> through `rest`. */
  ref?: Ref<HTMLInputElement>;
}

export function SearchField({
  label,
  hint,
  busy = false,
  disabled,
  className,
  "data-force": forced,
  ...rest
}: SearchProps) {
  return (
    <span
      className={className === undefined ? "field" : `field ${className}`}
      data-disabled={disabled || undefined}
      data-busy={busy || undefined}
      data-force={forced}
    >
      <svg className="field-icon" viewBox="0 0 14 14" aria-hidden="true" focusable="false">
        <circle cx="6" cy="6" r="4.5" />
        <path d="M9.5 9.5 L13 13" />
      </svg>
      <input
        type="search"
        aria-label={label}
        placeholder={rest.placeholder ?? label}
        disabled={disabled}
        aria-busy={busy || undefined}
        {...rest}
      />
      {busy && <span className="progress progress-mini" aria-hidden="true" />}
      {hint !== undefined && <Kbd>{hint}</Kbd>}
    </span>
  );
}

interface CheckProps {
  label: ReactNode;
  checked?: boolean;
  indeterminate?: boolean;
  defaultChecked?: boolean;
  disabled?: boolean | undefined;
  onCheckedChange?: (checked: boolean) => void;
  "data-force"?: string | undefined;
}

export function Checkbox({ label, ...props }: CheckProps) {
  return (
    <label className="check" data-disabled={props.disabled || undefined}>
      <BaseCheckbox.Root className="check-box" {...props}>
        <BaseCheckbox.Indicator className="check-mark" keepMounted />
      </BaseCheckbox.Root>
      <span>{label}</span>
    </label>
  );
}

interface SwitchProps {
  label: ReactNode;
  checked?: boolean;
  defaultChecked?: boolean;
  disabled?: boolean | undefined;
  onCheckedChange?: (checked: boolean) => void;
  "data-force"?: string | undefined;
}

export function Switch({ label, ...props }: SwitchProps) {
  return (
    <label className="switch" data-disabled={props.disabled || undefined}>
      <BaseSwitch.Root className="switch-track" {...props}>
        <BaseSwitch.Thumb className="switch-thumb" />
      </BaseSwitch.Root>
      <span>{label}</span>
    </label>
  );
}

export interface SegmentOption {
  value: string;
  label: string;
  disabled?: boolean | undefined;
}

/** Choose exactly one of a few options: radio-group semantics (arrow keys move the choice). */
export function Segmented({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  disabled,
  force,
}: {
  label: string;
  options: readonly SegmentOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  disabled?: boolean | undefined;
  /** Lab only: force a visual state on one option ("value:hover"). */
  force?: string | undefined;
}) {
  const [forcedValue, forcedState] = force?.split(":") ?? [];
  return (
    <RadioGroup
      className="seg"
      aria-label={label}
      value={value}
      defaultValue={defaultValue}
      onValueChange={(v) => onValueChange?.(String(v))}
      disabled={disabled}
    >
      {options.map((o) => (
        <Radio.Root
          key={o.value}
          value={o.value}
          className="seg-item"
          disabled={o.disabled}
          data-force={o.value === forcedValue ? forcedState : undefined}
        >
          {o.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}

export interface TabItem {
  value: string;
  label: string;
  /** Count shown after the label (observed number), when there is one. */
  count?: number;
  disabled?: boolean | undefined;
  panel: ReactNode;
}

/** Numbered tabs (Alt+1…9 when `shortcuts`), the count after the label, accent number and
 *  underline on the current tab. */
export function Tabs({
  label,
  items,
  value,
  defaultValue,
  onValueChange,
  shortcuts = false,
  force,
}: {
  label: string;
  items: readonly TabItem[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  shortcuts?: boolean;
  force?: string | undefined;
}) {
  const [own, setOwn] = useState(defaultValue ?? items[0]?.value ?? "");
  const current = value ?? own;
  /** True for one slide after the user changed the tab (C10.4b): only that moves the
   *  underline; a layout change (new counts on another endpoint) moves it at once. */
  const [slide, setSlide] = useState(false);
  const select = (v: string) => {
    if (v !== current) setSlide(true);
    setOwn(v);
    onValueChange?.(v);
  };
  useEffect(() => {
    if (!slide) return;
    const timer = setTimeout(() => setSlide(false), DURATION.slide);
    return () => clearTimeout(timer);
  }, [slide, current]);
  const [forcedValue, forcedState] = force?.split(":") ?? [];
  useEffect(() => {
    if (!shortcuts) return;
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const n = Number.parseInt(e.key, 10);
      const item = items[n - 1];
      if (item !== undefined && !item.disabled) {
        e.preventDefault();
        select(item.value);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  return (
    <BaseTabs.Root className="tabs-root" value={current} onValueChange={(v) => select(String(v))}>
      <BaseTabs.List className="tabs" aria-label={label} data-slide={slide || undefined}>
        {items.map((t, i) => (
          <BaseTabs.Tab
            key={t.value}
            value={t.value}
            className="tab"
            disabled={t.disabled}
            data-force={t.value === forcedValue ? forcedState : undefined}
            aria-keyshortcuts={shortcuts && i < 9 ? `Alt+${i + 1}` : undefined}
          >
            {shortcuts && i < 9 && <span className="tab-n">{i + 1}</span>}
            {t.label}
            {t.count !== undefined && (
              <span className="tab-count">{t.count.toLocaleString("en-US")}</span>
            )}
          </BaseTabs.Tab>
        ))}
        {/* The accent underline: 1 px wide, scaled to the active tab, so position and width
            move together on transform alone (Base UI reports both). */}
        <BaseTabs.Indicator
          className="tabs-indicator"
          style={(s) =>
            s.activeTabPosition === null || s.activeTabSize === null
              ? { opacity: 0 }
              : {
                  transform: `translateX(${String(s.activeTabPosition.left)}px) scaleX(${String(s.activeTabSize.width)})`,
                }
          }
        />
      </BaseTabs.List>
      {/* Content only for the selected tab: Base UI keeps a closing panel mounted until its exit
          completes (a frame or more), which drew the old panel, a revealed value included,
          under the new one (C10.6). Panels never animate, so nothing waits on that exit. */}
      {items.map((t) => (
        <BaseTabs.Panel key={t.value} value={t.value} className="tab-panel">
          {t.value === current ? t.panel : null}
        </BaseTabs.Panel>
      ))}
    </BaseTabs.Root>
  );
}
