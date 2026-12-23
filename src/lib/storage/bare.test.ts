import { crc32 } from "node:zlib";
import { describe, expect, it } from "vitest";
import { bare, bareFile } from "./bare";

const latin = (words: string) => Buffer.from(words, "latin1");
const u16 = (n: number) => Buffer.from([n >> 8, n & 255]);
const u32 = (n: number) => Buffer.from([n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]);
const file = (...parts: Uint8Array[]) => new Uint8Array(Buffer.concat(parts));

/** What a phone writes beside a photo: its name, and which way is up. */
const phone = (way: number) => {
  const name = latin("Phone of Anna\0");
  return Buffer.concat([latin("MM\0*"), u32(8), u16(2), u16(0x010f), u16(2), u32(name.length), u32(38), u16(0x0112), u16(3), u32(1), u16(way), u16(0), u32(0), name]);
};
/** All that may be left of it. */
const wayUp = (way: number) => Buffer.concat([latin("MM\0*"), u32(8), u16(1), u16(0x0112), u16(3), u32(1), u16(way), u16(0), u32(0)]);

const part = (marker: number, data: Uint8Array) => Buffer.concat([Buffer.from([0xff, marker]), u16(data.length + 2), data]);
const jpeg = (...parts: Uint8Array[]) =>
  file(Buffer.from([0xff, 0xd8]), part(0xe0, latin("JFIF\0\x01\x01\0\0\x01\0\x01\0\0")), ...parts, part(0xdb, Buffer.alloc(65, 16)), part(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([1, 2, 0xff, 0, 3, 0xff, 0xd0, 4, 0xff, 0xd9]));
const exif = (note: Uint8Array) => part(0xe1, Buffer.concat([latin("Exif\0\0"), note]));
const colours = part(0xe2, latin("ICC_PROFILE\0\x01\x01the colours"));

const chunk = (kind: string, data: Uint8Array) => Buffer.concat([u32(data.length), latin(kind), data, u32(crc32(Buffer.concat([latin(kind), data])))]);
const png = (...chunks: Uint8Array[]) => file(latin("\x89PNG\r\n\x1a\n"), chunk("IHDR", Buffer.alloc(13)), ...chunks, chunk("IDAT", latin("pixels")), chunk("IEND", Buffer.alloc(0)));

const block = (kind: string, data: Uint8Array) => Buffer.concat([latin(kind), Buffer.from([data.length, 0, 0, 0]), data, Buffer.alloc(data.length % 2)]);
const webp = (...blocks: Uint8Array[]) => {
  const inside = Buffer.concat([latin("WEBP"), ...blocks]);
  return file(latin("RIFF"), Buffer.from([inside.length & 255, inside.length >> 8, 0, 0]), inside);
};
const flags = (bits: number) => block("VP8X", Buffer.from([bits, 0, 0, 0, 9, 0, 0, 9, 0, 0]));

const box = (kind: string, ...inside: Uint8Array[]) => {
  const all = Buffer.concat(inside);
  return Buffer.concat([u32(all.length + 8), latin(kind), all]);
};
/** An AVIF with a picture and two notes, laid out as encoders do. The notes lie behind the picture. */
const avif = (one: Uint8Array, two: Uint8Array) => {
  const picture = latin("pixels");
  const name = (id: number, kind: string) => box("infe", Buffer.from([2, 0, 0, 0]), u16(id), u16(0), latin(kind));
  const build = (at: number) => {
    const place = (id: number, start: number, length: number) => Buffer.concat([u16(id), u16(0), u16(1), u32(start), u32(length)]);
    const names = box("iinf", u32(0), u16(3), name(1, "av01\0"), name(2, "Exif\0"), name(3, "mime\0application/rdf+xml\0"));
    const places = box("iloc", u32(0), Buffer.from([0x44, 0]), u16(3), place(1, at, 6), place(2, at + 6, one.length), place(3, at + 6 + one.length, two.length));
    return Buffer.concat([box("ftyp", latin("avif\0\0\0\0avifmif1")), box("meta", u32(0), names, places)]);
  };
  return file(build(build(0).length + 8), box("mdat", picture, one, two));
};

describe("a picture without what was written beside it", () => {
  it("loses the name of the phone and everything like it, and nothing else", () => {
    const notes = [exif(phone(1)), part(0xe1, latin("http://ns.adobe.com/xap/1.0/\0<x>Anna</x>")), part(0xed, latin("Photoshop 3.0\0Anna")), part(0xfe, latin("by Anna"))];
    expect(bare(jpeg(...notes, colours))).toEqual(jpeg(colours));
    // Phones hang a short film behind the photo.
    expect(bare(file(jpeg(exif(phone(1))), latin("....ftypmp42 a film of Anna")))).toEqual(jpeg());
    expect(bare(png(chunk("tEXt", latin("Author\0Anna")), chunk("eXIf", phone(1)), chunk("gAMA", u32(45_455))))).toEqual(png(chunk("gAMA", u32(45_455))));
    expect(bare(webp(flags(0x2c), block("ICCP", latin("c")), block("VP8 ", latin("pixels")), block("EXIF", phone(1)), block("XMP ", latin("<x>Anna</x>"))))).toEqual(webp(flags(0x20), block("ICCP", latin("c")), block("VP8 ", latin("pixels"))));
  });

  it("still stands upright", () => {
    expect(bare(jpeg(exif(phone(6))))).toEqual(jpeg(exif(wayUp(6))));
    expect(bare(png(chunk("eXIf", phone(8))))).toEqual(png(chunk("eXIf", wayUp(8))));
    expect(bare(webp(flags(0x08), block("VP8 ", latin("pixels")), block("EXIF", phone(3))))).toEqual(webp(flags(0x08), block("VP8 ", latin("pixels")), block("EXIF", wayUp(3))));
    // Of two notes the first one counts, as in browsers.
    expect(bare(jpeg(exif(phone(3)), exif(phone(6))))).toEqual(jpeg(exif(wayUp(3))));
  });

  it("goes on moving when it is an animation", () => {
    const start = Buffer.concat([latin("GIF89a"), Buffer.from([1, 0, 1, 0, 0x80, 0, 0]), Buffer.alloc(6)]);
    const again = Buffer.concat([Buffer.from([0x21, 0xff, 11]), latin("NETSCAPE2.0"), Buffer.from([3, 1, 0, 0, 0])]);
    const frame = Buffer.from([0x21, 0xf9, 4, 0, 10, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x4c, 1, 0]);
    const note = Buffer.concat([Buffer.from([0x21, 0xfe, 7]), latin("by Anna"), Buffer.from([0])]);
    const editor = Buffer.concat([Buffer.from([0x21, 0xff, 11]), latin("XMP DataXMP"), Buffer.from([4]), latin("Anna"), Buffer.from([0])]);
    const end = Buffer.from([0x3b]);
    expect(bare(file(start, again, note, frame, editor, frame, end))).toEqual(file(start, again, frame, frame, end));
  });

  it("keeps its length as an AVIF, where every part is found by its place", () => {
    const [one, two] = [Buffer.concat([u32(0), phone(1)]), latin("<x>Anna</x>")];
    expect(bare(avif(one, two))).toEqual(avif(Buffer.alloc(one.length), Buffer.alloc(two.length)));
  });

  it("is left alone when there is nothing to take out, or nothing to be sure of", () => {
    for (const same of [jpeg(), jpeg(colours), png(), webp(block("VP8 ", latin("pixels"))), file(latin("<svg xmlns='http://www.w3.org/2000/svg'/>")), new Uint8Array(3)]) expect(bare(same)).toEqual(same);
    // Cut off anywhere, it is still a file, and never throws.
    const whole = jpeg(exif(phone(6)), colours);
    for (let length = 0; length < whole.length; length += 1) expect(bare(whole.slice(0, length)).length).toBeLessThanOrEqual(length);
  });

  it("can be a file", async () => {
    const photo = await bareFile(new Blob([jpeg(exif(phone(1)))], { type: "image/jpeg" }));
    expect(photo.type).toBe("image/jpeg");
    expect(new Uint8Array(await photo.arrayBuffer())).toEqual(jpeg());
    const plain = new Blob([jpeg()], { type: "image/jpeg" });
    expect(await bareFile(plain)).toBe(plain);
  });
});
