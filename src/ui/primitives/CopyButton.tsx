// Copy with confirmation (C10.4d, MOTION.md storyboard 5): the copy icon crossfades to a check
// and the label reads "Copied" for 1.5 s, then both return. The crossfade is a CSS transition
// under the pointer gate (a copy by Enter swaps at once); the text simply changes. The
// confirmation follows the real write: it shows only after the clipboard accepted the text.
import { useEffect, useState } from "react";
import { COPIED_MS } from "../../motion/timing";
import { Button } from "./Button";
import { Icon } from "./Icon";

interface Props {
  /** What to copy; read when pressed. */
  text: () => string;
  /** The accessible name of the action (e.g. "Copy JSON Schema"). */
  label: string;
  write?: (text: string) => Promise<void>;
}

const clipboard = (text: string) => navigator.clipboard.writeText(text);

export function CopyButton({ text, label, write = clipboard }: Props) {
  const [copies, setCopies] = useState(0);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (copies === 0) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copies]);
  return (
    <Button
      size="sm"
      aria-label={label}
      data-copied={copied || undefined}
      onClick={() => {
        void write(text()).then(() => {
          setCopied(true);
          setCopies((n) => n + 1);
        });
      }}
    >
      <span className="copy-icons" aria-hidden="true">
        <Icon name="copy" />
        <Icon name="check" />
      </span>
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}
