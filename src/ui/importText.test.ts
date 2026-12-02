import { describe, expect, it } from "vitest";
import { displayName } from "./importText";

describe("displayName (untrusted-input rule 6)", () => {
  it("makes bidi overrides, isolates, marks and controls visible as U+FFFD", () => {
    expect(displayName("invoice‮gnp.har")).toBe("invoice�gnp.har");
    expect(displayName("a⁦b⁩c‏d")).toBe("a�b�c�d");
    expect(displayName("tab\there\u0000\u007F\u0085")).toBe("tab�here���");
  });

  it("keeps ordinary names, other scripts and astral characters whole", () => {
    expect(displayName("checkout-session (2).har")).toBe("checkout-session (2).har");
    expect(displayName("заказы-日本.har")).toBe("заказы-日本.har");
    expect(displayName("trace-\u{1F600}.har")).toBe("trace-\u{1F600}.har");
  });

  it("is linear on a long name", () => {
    const name = "‮".repeat(200_000);
    expect(displayName(name)).toBe("�".repeat(200_000));
  });
});
