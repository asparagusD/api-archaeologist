// The bottom strip (handoff C03 "Key strip", every screen): the Key — the four line styles, the
// presence pie and the find number, each with its word — and the status line. Ctrl L hides the
// Key; the status line stays, so announcements are never hidden with it.
import type { ReactNode } from "react";
import { EvidenceRule, WithheldRule } from "../primitives/Evidence";
import { PresencePie } from "../primitives/PresencePie";

export function KeyStrip({ shown, status }: { shown: boolean; status?: ReactNode }) {
  return (
    <footer className="shell-key">
      {shown && (
        <>
          <h2 className="shell-key-title">Key</h2>
          <ul className="shell-key-items">
            <li>
              <EvidenceRule level="Observed multiple times" /> Observed
            </li>
            <li>
              <EvidenceRule level="Inferred from multiple samples" /> Inferred
            </li>
            <li>
              <WithheldRule /> Withheld
            </li>
            <li>
              <EvidenceRule level="Uncertain" /> Uncertain
            </li>
            <li>
              <PresencePie k={3} n={4} /> Present in k/n samples
            </li>
            <li>
              <span className="find">№</span> Find number: entry position
            </li>
          </ul>
        </>
      )}
      {/* The status line shrinks first, with an ellipsis; its full text is in the title. */}
      <span className="shell-key-end">
        <p
          className="shell-status"
          role="status"
          aria-live="polite"
          title={typeof status === "string" ? status : undefined}
        >
          {status}
        </p>
        <span className="shell-key-hint">{shown ? "Ctrl L hides" : "Ctrl L shows the Key"}</span>
      </span>
    </footer>
  );
}
