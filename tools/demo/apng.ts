// An animated PNG from same-sized PNG frames (C10.5b), with no dependency: each frame's image
// data is reused as is (IDAT for the first frame, fdAT for the rest) under the APNG chunks
// acTL and fcTL. Every frame covers the whole canvas, so no blending or disposal is needed.
import { crc32 } from "node:zlib";

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

interface Chunk {
  type: string;
  data: Buffer;
}

export function chunks(png: Buffer): Chunk[] {
  if (!png.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG");
  const out: Chunk[] = [];
  let at = 8;
  while (at < png.length) {
    const length = png.readUInt32BE(at);
    const type = png.toString("latin1", at + 4, at + 8);
    out.push({ type, data: png.subarray(at + 8, at + 8 + length) });
    at += 12 + length;
  }
  return out;
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "latin1");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}

export interface Frame {
  png: Buffer;
  /** How long the frame shows, in milliseconds. */
  ms: number;
}

/** Frames must share one IHDR (size, depth, colour type); the result loops forever. */
export function apng(frames: readonly Frame[]): Buffer {
  const first = frames[0];
  if (first === undefined) throw new Error("no frames");
  const ihdr = chunks(first.png).find((c) => c.type === "IHDR");
  if (ihdr === undefined) throw new Error("no IHDR");
  const width = ihdr.data.readUInt32BE(0);
  const height = ihdr.data.readUInt32BE(4);
  const parts: Buffer[] = [SIGNATURE, chunk("IHDR", ihdr.data)];
  const actl = Buffer.alloc(8);
  actl.writeUInt32BE(frames.length, 0);
  actl.writeUInt32BE(0, 4);
  parts.push(chunk("acTL", actl));
  let sequence = 0;
  frames.forEach((frame, index) => {
    const own = chunks(frame.png);
    const header = own.find((c) => c.type === "IHDR");
    if (header === undefined || !header.data.equals(ihdr.data)) {
      throw new Error(`frame ${String(index)} differs in size or format`);
    }
    const fctl = Buffer.alloc(26);
    fctl.writeUInt32BE(sequence++, 0);
    fctl.writeUInt32BE(width, 4);
    fctl.writeUInt32BE(height, 8);
    fctl.writeUInt32BE(0, 12);
    fctl.writeUInt32BE(0, 16);
    fctl.writeUInt16BE(Math.round(frame.ms), 20);
    fctl.writeUInt16BE(1000, 22);
    fctl.writeUInt8(0, 24); // dispose: none
    fctl.writeUInt8(0, 25); // blend: source
    parts.push(chunk("fcTL", fctl));
    for (const c of own.filter((c) => c.type === "IDAT")) {
      if (index === 0) {
        parts.push(chunk("IDAT", c.data));
      } else {
        const seq = Buffer.alloc(4);
        seq.writeUInt32BE(sequence++, 0);
        parts.push(chunk("fdAT", Buffer.concat([seq, c.data])));
      }
    }
  });
  parts.push(chunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(parts);
}
