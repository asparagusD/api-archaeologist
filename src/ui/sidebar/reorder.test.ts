import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { installWaapi } from "../../motion/waapi.fake";
import { REORDER_MAX_ROWS } from "../../motion/tokens";
import { captureOrder, playReorder } from "./reorder";

let waapi: ReturnType<typeof installWaapi>;
beforeEach(() => {
  waapi = installWaapi();
});
afterEach(() => {
  waapi.restore();
  document.body.replaceChildren();
  delete document.documentElement.dataset.motion;
});

/** A list whose items report the given tops. */
function list(items: [string, number][]): HTMLElement {
  const root = document.createElement("div");
  for (const [key, top] of items) {
    const el = document.createElement("div");
    if (key.startsWith("h:")) el.dataset.origin = key.slice(2);
    else el.dataset.id = key;
    el.getBoundingClientRect = () => ({ left: 0, top }) as DOMRect;
    root.append(el);
  }
  document.body.append(root);
  return root;
}

describe("list reorder on sort (C10.4d, storyboard 5)", () => {
  it("rows and origin headers drawn in both orders slide from their old place, transform only", () => {
    const before = captureOrder(
      list([
        ["h:a", 0],
        ["x", 30],
        ["y", 60],
        ["z", 90],
      ]),
    );
    document.body.replaceChildren();
    const after = list([
      ["h:a", 0],
      ["z", 30],
      ["x", 60],
      ["new", 90],
    ]);
    const played = playReorder(after, before);
    // h:a did not move; z and x did; "new" was not drawn before and appears at once.
    expect(played).toHaveLength(2);
    expect(waapi.all.map((a) => a.frames[0]?.transform)).toEqual([
      "translate(0px, 60px)",
      "translate(0px, -30px)",
    ]);
    for (const a of waapi.all) {
      expect(a.options.duration).toBe(200);
      for (const f of a.frames)
        for (const k of Object.keys(f)) expect(["transform", "opacity"]).toContain(k);
    }
  });

  it("more than 40 moving rows reorder at once", () => {
    // An even count reversed moves every row.
    const n = REORDER_MAX_ROWS + 2;
    const keys = Array.from({ length: n }, (_, i) => `r${String(i)}`);
    const before = captureOrder(list(keys.map((k, i) => [k, i * 30])));
    document.body.replaceChildren();
    const after = list([...keys].reverse().map((k, i) => [k, i * 30]));
    expect(playReorder(after, before)).toHaveLength(0);
  });

  it("reduced motion: the reorder is instant", () => {
    document.documentElement.dataset.motion = "reduce";
    const before = captureOrder(
      list([
        ["x", 0],
        ["y", 30],
      ]),
    );
    document.body.replaceChildren();
    expect(
      playReorder(
        list([
          ["y", 0],
          ["x", 30],
        ]),
        before,
      ),
    ).toHaveLength(0);
  });
});
