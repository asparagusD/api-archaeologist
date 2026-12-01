// The engine's thresholds in one versioned, frozen object (evidence-integrity rule 4; DATA_MODEL
// "Policy"). Code reads these values and never hard-codes them. This is the ingest part of the
// table; C4–C6 add the normalize, schema, params, redact, classify, view and reveal rows.
// Sizes are decimal: 1 MB = 1,000,000 bytes, as SPEC §5.4's 500 MB is read.

export interface Policy {
  /** Written into every export so a reader knows which rules produced it. */
  readonly version: string;
  readonly limits: {
    readonly fileRefuseBytes: number;
    readonly supportedFileBytes: number;
    readonly maxHarDepth: number;
    readonly maxBodyBytes: number;
    readonly maxBodyJsonDepth: number;
  };
}

export const policy: Policy = Object.freeze({
  version: "0.2.0",
  limits: Object.freeze({
    /** ADR-0003 (SPEC §5.4): larger files are refused unread, naming the limit. */
    fileRefuseBytes: 500_000_000,
    /**
     * ADR-0003 (A17): above this the import warns it may run out of memory and asks to continue
     * (`file-above-supported`). A placeholder until the C3 benchmark measures it.
     */
    supportedFileBytes: 100_000_000,
    /** ADR-0003: string-aware nesting pre-scan of the whole file; the root counts as level 1. */
    maxHarDepth: 64,
    /** ADR-0003 (SPEC §5.4): larger bodies are not parsed or displayed (`too-large`). */
    maxBodyBytes: 10_000_000,
    /** ADR-0003 (SPEC §5.4): deeper bodies are not parsed (`too-deep`). */
    maxBodyJsonDepth: 64,
  }),
});
