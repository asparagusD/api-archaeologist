// The README demo (C10.5b, ADR-0036) is development only: its filming tool lives in tools/demo,
// no shipped module or the app's HTML imports it, so `vite build` cannot bundle it. Also checks
// the APNG writer it uses on two tiny frames.
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { apng, chunks } from "../../tools/demo/apng.ts";
import { listFiles, readText } from "./read";

describe("README demo stays out of production", () => {
  it("lives in tools/demo, outside src/", () => {
    expect(listFiles("tools/demo")).toEqual(
      expect.arrayContaining(["tools/demo/apng.ts", "tools/demo/readme.ts"]),
    );
    expect(listFiles("src").filter((f) => /readme|apng/i.test(f) && !f.endsWith(".md"))).toEqual(
      [],
    );
  });

  it("no module in src/ and not index.html refers to tools/", () => {
    for (const f of listFiles("src").filter((f) => /\.(ts|tsx|css)$/.test(f))) {
      if (/\.test\.tsx?$/.test(f)) continue;
      expect(readText(f), f).not.toMatch(/(from\s+|import\(\s*)["'][^"']*\btools\//);
    }
    expect(readText("index.html")).not.toMatch(/tools\//);
  });
});

/** A 1x1 RGB PNG of one colour. */
function pixel(r: number, g: number, b: number): Buffer {
  const crcTable = (buf: Buffer) => {
    let c = ~0;
    for (const byte of buf) {
      c ^= byte;
      for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
    return ~c >>> 0;
  };
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crcTable(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(Buffer.from([0, r, g, b]))),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

describe("APNG writer", () => {
  it("writes acTL, one fcTL per frame, IDAT then fdAT, with frame delays", () => {
    const out = apng([
      { png: pixel(255, 0, 0), ms: 500 },
      { png: pixel(0, 0, 255), ms: 1200 },
    ]);
    const types = chunks(out).map((c) => c.type);
    expect(types).toEqual(["IHDR", "acTL", "fcTL", "IDAT", "fcTL", "fdAT", "IEND"]);
    const fctl = chunks(out).filter((c) => c.type === "fcTL");
    expect(fctl.map((c) => [c.data.readUInt32BE(0), c.data.readUInt16BE(20)])).toEqual([
      [0, 500],
      [1, 1200],
    ]);
    const fdat = chunks(out).find((c) => c.type === "fdAT");
    expect(fdat?.data.readUInt32BE(0)).toBe(2);
  });

  it("refuses frames of different sizes", () => {
    const wide = Buffer.from(pixel(0, 0, 0));
    wide.writeUInt32BE(2, 16); // IHDR width 2 (the CRC no longer matters to the comparison)
    expect(() =>
      apng([
        { png: pixel(0, 0, 0), ms: 100 },
        { png: wide, ms: 100 },
      ]),
    ).toThrow(/differs/);
  });
});
