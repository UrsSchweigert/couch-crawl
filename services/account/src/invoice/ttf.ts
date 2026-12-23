/**
 * Just enough of TrueType to put a font into a PDF: the glyph of a character, its width, and a
 * copy of the font that holds only the outlines used. Glyph numbers stay as they are.
 */
export class Font {
  private readonly tables = new Map<string, Buffer>();
  readonly unitsPerEm: number;
  readonly ascent: number;
  readonly descent: number;
  readonly box: number[];
  private readonly glyphs = new Map<number, number>();
  private readonly glyphCount: number;

  constructor(
    data: Buffer,
    readonly name: string,
  ) {
    for (let i = 0; i < data.readUInt16BE(4); i++) {
      const entry = 12 + 16 * i;
      const offset = data.readUInt32BE(entry + 8);
      const tag = data.toString("latin1", entry, entry + 4);
      this.tables.set(tag, data.subarray(offset, offset + data.readUInt32BE(entry + 12)));
    }
    const head = this.table("head");
    this.unitsPerEm = head.readUInt16BE(18);
    this.box = [36, 38, 40, 42].map((at) => this.units(head.readInt16BE(at)));
    const hhea = this.table("hhea");
    this.ascent = this.units(hhea.readInt16BE(4));
    this.descent = this.units(hhea.readInt16BE(6));
    this.glyphCount = this.table("maxp").readUInt16BE(4);
    this.readCharacters();
  }

  private table(tag: string): Buffer {
    const found = this.tables.get(tag);
    if (!found) throw new Error(`font without ${tag}`);
    return found;
  }

  /** The Unicode character map (format 4: all of the basic plane). */
  private readCharacters(): void {
    const cmap = this.table("cmap");
    for (let i = 0; i < cmap.readUInt16BE(2); i++) {
      const platform = cmap.readUInt16BE(4 + 8 * i);
      const encoding = cmap.readUInt16BE(6 + 8 * i);
      const at = cmap.readUInt32BE(8 + 8 * i);
      if (platform !== 3 || encoding !== 1 || cmap.readUInt16BE(at) !== 4) continue;
      const count = cmap.readUInt16BE(at + 6) / 2;
      const ends = at + 14;
      const starts = ends + 2 * count + 2;
      const deltas = starts + 2 * count;
      const offsets = deltas + 2 * count;
      for (let s = 0; s < count; s++) {
        const start = cmap.readUInt16BE(starts + 2 * s);
        const end = cmap.readUInt16BE(ends + 2 * s);
        const delta = cmap.readUInt16BE(deltas + 2 * s);
        const offset = cmap.readUInt16BE(offsets + 2 * s);
        for (let code = start; code <= end && code < 0xffff; code++) {
          let glyph = code;
          if (offset) {
            glyph = cmap.readUInt16BE(offsets + 2 * s + offset + 2 * (code - start));
            if (!glyph) continue;
          }
          glyph = (glyph + delta) & 0xffff;
          if (glyph) this.glyphs.set(code, glyph);
        }
      }
      return;
    }
    throw new Error("font without a Unicode map");
  }

  /** Font units as thousandths of the size. */
  private units(value: number): number {
    return (value * 1000) / this.unitsPerEm;
  }

  /** Undefined where the font has no such character. */
  glyph(code: number): number | undefined {
    return this.glyphs.get(code);
  }

  width(glyph: number): number {
    const metrics = this.table("hmtx");
    const count = this.table("hhea").readUInt16BE(34);
    return this.units(metrics.readUInt16BE(4 * Math.min(glyph, count - 1)));
  }

  private outline(glyph: number): Buffer {
    const loca = this.table("loca");
    const long = this.table("head").readInt16BE(50) === 1;
    const at = (i: number): number =>
      long ? loca.readUInt32BE(4 * i) : 2 * loca.readUInt16BE(2 * i);
    return this.table("glyf").subarray(at(glyph), at(glyph + 1));
  }

  /** The glyphs that one is put together from. */
  private parts(glyph: number): number[] {
    const data = this.outline(glyph);
    if (data.length === 0 || data.readInt16BE(0) >= 0) return [];
    const found: number[] = [];
    let at = 10;
    for (;;) {
      const flags = data.readUInt16BE(at);
      found.push(data.readUInt16BE(at + 2));
      // Arguments as words or bytes, then a scale of one, two or four numbers.
      at += 4 + (flags & 1 ? 4 : 2);
      at += flags & 8 ? 2 : flags & 64 ? 4 : flags & 128 ? 8 : 0;
      if (!(flags & 32)) return found;
    }
  }

  subset(used: Iterable<number>): Buffer {
    const keep = new Set<number>([0]);
    const add = (glyph: number): void => {
      if (keep.has(glyph)) return;
      keep.add(glyph);
      this.parts(glyph).forEach(add);
    };
    for (const glyph of used) add(glyph);

    const loca = Buffer.alloc(4 * (this.glyphCount + 1));
    const outlines: Buffer[] = [];
    let length = 0;
    for (let glyph = 0; glyph < this.glyphCount; glyph++) {
      loca.writeUInt32BE(length, 4 * glyph);
      if (!keep.has(glyph)) continue;
      const data = this.outline(glyph);
      const padded = Buffer.alloc(Math.ceil(data.length / 4) * 4);
      data.copy(padded);
      outlines.push(padded);
      length += padded.length;
    }
    loca.writeUInt32BE(length, 4 * this.glyphCount);

    const head = Buffer.from(this.table("head"));
    head.writeUInt32BE(0, 8);
    head.writeInt16BE(1, 50);
    const made: [string, Buffer][] = [
      ["cvt ", this.tables.get("cvt ")],
      ["fpgm", this.tables.get("fpgm")],
      ["glyf", Buffer.concat(outlines)],
      ["head", head],
      ["hhea", this.table("hhea")],
      ["hmtx", this.table("hmtx")],
      ["loca", loca],
      ["maxp", this.table("maxp")],
      ["prep", this.tables.get("prep")],
    ].filter((entry): entry is [string, Buffer] => entry[1] !== undefined);
    return assemble(made);
  }
}

function sum(data: Buffer): number {
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    let word = 0;
    for (let b = 0; b < 4; b++) word = word * 256 + (data[i + b] ?? 0);
    total = (total + word) % 0x1_0000_0000;
  }
  return total;
}

/** A font file of these tables, with its check sums. */
function assemble(tables: [string, Buffer][]): Buffer {
  const header = Buffer.alloc(12 + 16 * tables.length);
  const power = 2 ** Math.floor(Math.log2(tables.length));
  header.writeUInt32BE(0x00010000, 0);
  header.writeUInt16BE(tables.length, 4);
  header.writeUInt16BE(16 * power, 6);
  header.writeUInt16BE(Math.log2(power), 8);
  header.writeUInt16BE(16 * (tables.length - power), 10);
  const bodies: Buffer[] = [];
  let offset = header.length;
  let headAt = 0;
  tables.forEach(([tag, data], i) => {
    const padded = Buffer.alloc(Math.ceil(data.length / 4) * 4);
    data.copy(padded);
    const entry = 12 + 16 * i;
    header.write(tag, entry, "latin1");
    header.writeUInt32BE(sum(padded), entry + 4);
    header.writeUInt32BE(offset, entry + 8);
    header.writeUInt32BE(data.length, entry + 12);
    if (tag === "head") headAt = offset;
    offset += padded.length;
    bodies.push(padded);
  });
  const file = Buffer.concat([header, ...bodies]);
  file.writeUInt32BE((0xb1b0afba - sum(file) + 0x1_0000_0000) % 0x1_0000_0000, headAt + 8);
  return file;
}
