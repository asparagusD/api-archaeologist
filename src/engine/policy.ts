// The engine's thresholds in one versioned object (evidence-integrity rule 4; DATA_MODEL Policy).
// Code reads these values; it never hard-codes them. C3 adds the rest of the policy table.

export const policy = {
  version: "0.1.0",
  limits: {
    /** SPEC §5.4 / ADR-0003: larger files are refused unread. 500 MB read as 500,000,000 bytes. */
    fileRefuseBytes: 500_000_000,
  },
} as const;
