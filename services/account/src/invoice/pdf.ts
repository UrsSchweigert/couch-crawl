/**
 * The invoice as a page: PDF/A-3b with the XML embedded, as ZUGFeRD / Factur-X wants it. Written
 * by hand: one page, text and lines in black and grey, two fonts.
 */
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import type { Font } from "./ttf";

export interface Fonts {
  regular: Font;
  bold: Font;
}

export interface Text {
  x: number;
  /** From the top of the page, in points. */
  y: number;
  text: string;
  size?: number;
  bold?: boolean;
  grey?: boolean;
  /** `x` is where the text ends. */
  right?: boolean;
}

export interface Rule {
  x: number;
  y: number;
  to: number;
}

export interface Page {
  texts: Text[];
  rules: Rule[];
}

export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;

/** Glyphs of a text; what the font lacks comes out as `?`. */
const glyphsOf = (font: Font, text: string): [glyph: number, code: number][] =>
  [...text].map((character) => {
    const code = character.codePointAt(0)!;
    const glyph = font.glyph(code);
    return glyph === undefined ? [font.glyph(63)!, 63] : [glyph, code];
  });

export const textWidth = (font: Font, text: string, size: number): number =>
  (glyphsOf(font, text).reduce((sum, [glyph]) => sum + font.width(glyph), 0) * size) / 1000;

const hex = (value: number): string => value.toString(16).padStart(4, "0").toUpperCase();
const number = (value: number): string => String(Math.round(value * 1000) / 1000);
const xmlText = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A grey colour profile with gamma 2.2 (ICC 2.1), which PDF/A wants for the colours used. */
export function greyProfile(): Buffer {
  const d50 = [0x0000f6d6, 0x00010000, 0x0000d32d];
  const tag = (type: string, ...rest: Buffer[]): Buffer => {
    const data = Buffer.concat([Buffer.from(`${type}\0\0\0\0`, "latin1"), ...rest]);
    return Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
  };
  const words = (...values: number[]): Buffer => {
    const out = Buffer.alloc(4 * values.length);
    values.forEach((value, i) => out.writeUInt32BE(value, 4 * i));
    return out;
  };
  const name = Buffer.from("Grey gamma 2.2\0", "latin1");
  const tags: [string, Buffer][] = [
    ["desc", tag("desc", words(name.length), name, Buffer.alloc(4 + 4 + 2 + 1 + 67))],
    ["cprt", tag("text", Buffer.from("No copyright\0", "latin1"))],
    ["wtpt", tag("XYZ ", words(...d50))],
    ["kTRC", tag("curv", words(1), Buffer.from([0x02, 0x33]))],
  ];
  const table = [words(tags.length)];
  let offset = 128 + 4 + 12 * tags.length;
  for (const [signature, data] of tags) {
    table.push(Buffer.from(signature, "latin1"), words(offset, data.length));
    offset += data.length;
  }
  const header = Buffer.alloc(128);
  header.writeUInt32BE(offset, 0);
  header.writeUInt32BE(0x02100000, 8);
  header.write("mntrGRAYXYZ ", 12, "latin1");
  header.writeUInt16BE(2026, 24);
  header.writeUInt16BE(1, 26);
  header.writeUInt16BE(1, 28);
  header.write("acsp", 36, "latin1");
  d50.forEach((value, i) => header.writeUInt32BE(value, 68 + 4 * i));
  return Buffer.concat([header, ...table, ...tags.map(([, data]) => data)]);
}

function metadata(title: string, author: string, created: string): string {
  const property = (name: string, description: string): string =>
    `<rdf:li rdf:parseType="Resource"><pdfaProperty:name>${name}</pdfaProperty:name>` +
    "<pdfaProperty:valueType>Text</pdfaProperty:valueType>" +
    "<pdfaProperty:category>external</pdfaProperty:category>" +
    `<pdfaProperty:description>${description}</pdfaProperty:description></rdf:li>`;
  const schema = (prefix: string, uri: string): string => ` xmlns:${prefix}="${uri}"`;
  const FX = "urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#";
  return (
    '<?xpacket begin="\ufeff" id="W5M0MpCehiHzreSzNTczkc9d"?>\n' +
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">' +
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
    '<rdf:Description rdf:about=""' +
    schema("pdfaid", "http://www.aiim.org/pdfa/ns/id/") +
    schema("dc", "http://purl.org/dc/elements/1.1/") +
    schema("xmp", "http://ns.adobe.com/xap/1.0/") +
    schema("fx", FX) +
    ">" +
    "<pdfaid:part>3</pdfaid:part><pdfaid:conformance>B</pdfaid:conformance>" +
    `<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xmlText(title)}</rdf:li></rdf:Alt></dc:title>` +
    `<dc:creator><rdf:Seq><rdf:li>${xmlText(author)}</rdf:li></rdf:Seq></dc:creator>` +
    `<xmp:CreateDate>${created}</xmp:CreateDate>` +
    "<fx:DocumentType>INVOICE</fx:DocumentType>" +
    "<fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>" +
    "<fx:Version>1.0</fx:Version>" +
    "<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>" +
    "</rdf:Description>" +
    // PDF/A wants every property of its own kind described.
    '<rdf:Description rdf:about=""' +
    schema("pdfaExtension", "http://www.aiim.org/pdfa/ns/extension/") +
    schema("pdfaSchema", "http://www.aiim.org/pdfa/ns/schema#") +
    schema("pdfaProperty", "http://www.aiim.org/pdfa/ns/property#") +
    ">" +
    '<pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource">' +
    "<pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>" +
    `<pdfaSchema:namespaceURI>${FX}</pdfaSchema:namespaceURI>` +
    "<pdfaSchema:prefix>fx</pdfaSchema:prefix>" +
    "<pdfaSchema:property><rdf:Seq>" +
    property("DocumentFileName", "name of the embedded XML invoice file") +
    property("DocumentType", "INVOICE") +
    property("Version", "version of the Factur-X XML schema") +
    property("ConformanceLevel", "conformance level of the Factur-X data") +
    "</rdf:Seq></pdfaSchema:property>" +
    "</rdf:li></rdf:Bag></pdfaExtension:schemas>" +
    "</rdf:Description></rdf:RDF></x:xmpmeta>\n" +
    '<?xpacket end="w"?>'
  );
}

/** The bytes of the file. `created` is an ISO time such as `2027-01-04T10:00:00Z`. */
export function invoicePdf(
  page: Page,
  xml: string,
  fonts: Fonts,
  { title, author, created }: { title: string; author: string; created: string },
): Buffer {
  const objects: Buffer[] = [];
  const reserve = (): number => objects.push(Buffer.alloc(0));
  const set = (id: number, body: string | Buffer): void => {
    objects[id - 1] = Buffer.from(body);
  };
  const add = (body: string): number => {
    const id = reserve();
    set(id, body);
    return id;
  };
  const stream = (data: Buffer, entries = "", compress = true): number => {
    const body = compress ? deflateSync(data) : data;
    const filter = compress ? " /Filter /FlateDecode" : "";
    const id = reserve();
    set(
      id,
      Buffer.concat([
        Buffer.from(`<< ${entries}${filter} /Length ${body.length} >>\nstream\n`),
        body,
        Buffer.from("\nendstream"),
      ]),
    );
    return id;
  };
  const catalog = reserve();
  const pages = reserve();

  const used = { regular: new Map<number, number>(), bold: new Map<number, number>() };
  const draw = page.rules.map(
    ({ x, y, to }) =>
      `0.6 G 0.5 w ${number(x)} ${number(PAGE_HEIGHT - y)} m ${number(to)} ${number(PAGE_HEIGHT - y)} l S`,
  );
  for (const { x, y, text, size = 10, bold, grey, right } of page.texts) {
    const which = bold ? "bold" : "regular";
    const font = fonts[which];
    const glyphs = glyphsOf(font, text);
    for (const [glyph, code] of glyphs) used[which].set(glyph, code);
    const at = right ? x - textWidth(font, text, size) : x;
    draw.push(
      `BT /${which} ${size} Tf ${grey ? "0.35" : "0"} g ${number(at)} ${number(PAGE_HEIGHT - y)} Td ` +
        `<${glyphs.map(([glyph]) => hex(glyph)).join("")}> Tj ET`,
    );
  }

  const fontIds = (["regular", "bold"] as const).map((which) => {
    const font = fonts[which];
    const glyphs = [...used[which].keys()].sort((a, b) => a - b);
    const file = font.subset(glyphs);
    const name = `CCRAWL+${font.name}`;
    const embedded = stream(file, `/Length1 ${file.length}`);
    const descriptor = add(
      `<< /Type /FontDescriptor /FontName /${name} /Flags 4 ` +
        `/FontBBox [${font.box.map(number).join(" ")}] /ItalicAngle 0 ` +
        `/Ascent ${number(font.ascent)} /Descent ${number(font.descent)} ` +
        `/CapHeight ${number(font.ascent)} /StemV ${which === "bold" ? 120 : 80} ` +
        `/FontFile2 ${embedded} 0 R >>`,
    );
    const widths = glyphs.map((glyph) => `${glyph} [${number(font.width(glyph))}]`).join(" ");
    const descendant = add(
      `<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${name} ` +
        "/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> " +
        `/FontDescriptor ${descriptor} 0 R /CIDToGIDMap /Identity /W [${widths}] >>`,
    );
    const map = [...used[which]].map(([glyph, code]) => {
      const units = [...String.fromCodePoint(code)].join("").split("");
      return `<${hex(glyph)}> <${units.map((u) => hex(u.charCodeAt(0))).join("")}>`;
    });
    const blocks: string[] = [];
    for (let i = 0; i < map.length; i += 100) {
      const some = map.slice(i, i + 100);
      blocks.push(`${some.length} beginbfchar\n${some.join("\n")}\nendbfchar`);
    }
    const unicode = stream(
      Buffer.from(
        "/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n" +
          "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n" +
          "/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n" +
          "1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n" +
          `${blocks.join("\n")}\n` +
          "endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend",
      ),
    );
    return add(
      `<< /Type /Font /Subtype /Type0 /BaseFont /${name} /Encoding /Identity-H ` +
        `/DescendantFonts [${descendant} 0 R] /ToUnicode ${unicode} 0 R >>`,
    );
  });

  const content = stream(Buffer.from(draw.join("\n")));
  const sheet = add(
    `<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /regular ${fontIds[0]} 0 R /bold ${fontIds[1]} 0 R >> >> ` +
      `/Contents ${content} 0 R >>`,
  );
  set(pages, `<< /Type /Pages /Kids [${sheet} 0 R] /Count 1 >>`);

  const profile = stream(greyProfile(), "/N 1");
  const intent = add(
    "<< /Type /OutputIntent /S /GTS_PDFA1 /OutputConditionIdentifier (Grey gamma 2.2) " +
      `/Info (Grey gamma 2.2) /DestOutputProfile ${profile} 0 R >>`,
  );
  const data = Buffer.from(xml);
  const modified = `D:${created.replace(/[-:T]/g, "").slice(0, 14)}Z`;
  const embedded = stream(
    data,
    `/Type /EmbeddedFile /Subtype /text#2Fxml /Params << /Size ${data.length} /ModDate (${modified}) >>`,
  );
  const file = add(
    "<< /Type /Filespec /F (factur-x.xml) /UF (factur-x.xml) /AFRelationship /Alternative " +
      `/Desc (Factur-X invoice) /EF << /F ${embedded} 0 R /UF ${embedded} 0 R >> >>`,
  );
  const xmp = stream(
    Buffer.from(metadata(title, author, created)),
    "/Type /Metadata /Subtype /XML",
    false,
  );
  set(
    catalog,
    `<< /Type /Catalog /Pages ${pages} 0 R /Metadata ${xmp} 0 R /OutputIntents [${intent} 0 R] ` +
      `/Names << /EmbeddedFiles << /Names [(factur-x.xml) ${file} 0 R] >> >> /AF [${file} 0 R] >>`,
  );

  // The comment of high bytes says that the file is binary.
  const parts = [Buffer.from("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n", "latin1")];
  let length = parts[0]!.length;
  const offsets = objects.map((body, i) => {
    const object = Buffer.concat([
      Buffer.from(`${i + 1} 0 obj\n`),
      body,
      Buffer.from("\nendobj\n"),
    ]);
    parts.push(object);
    length += object.length;
    return length - object.length;
  });
  const id = createHash("sha256").update(xml).digest("hex").slice(0, 32);
  const xref = offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  parts.push(
    Buffer.from(
      `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${xref}` +
        `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /ID [<${id}> <${id}>] >>\n` +
        `startxref\n${length}\n%%EOF\n`,
    ),
  );
  return Buffer.concat(parts);
}
