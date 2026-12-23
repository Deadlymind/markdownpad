/**
 * A picture file without what a camera or a program wrote beside the picture: the place, the time, names, small
 * copies, even a short film behind it. Not a pixel is touched. The colour profile stays, because the picture would
 * look different without it, and so does the note that says which way is up.
 */

type Bytes = Uint8Array<ArrayBuffer>;

const text = (bytes: Bytes, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));
const latin = (words: string) => Uint8Array.from(words, (letter) => letter.charCodeAt(0));
const viewOf = (bytes: Bytes) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function join(parts: readonly Bytes[]): Bytes {
  const whole = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

/** Which way is up, 1 to 8, as an EXIF block says it. 0 when it says nothing about that. */
function wayUp(exif: Bytes): number {
  const order = text(exif, 0, 2);
  if (exif.length < 14 || (order !== "II" && order !== "MM")) return 0;
  const view = viewOf(exif);
  const little = order === "II";
  const first = view.getUint32(4, little);
  if (view.getUint16(2, little) !== 42 || first < 8 || first + 2 > exif.length) return 0;
  for (let at = first + 2, left = view.getUint16(first, little); left > 0 && at + 12 <= exif.length; at += 12, left -= 1) {
    if (view.getUint16(at, little) !== 0x0112) continue;
    const way = view.getUint16(at + 8, little);
    return way >= 1 && way <= 8 ? way : 0;
  }
  return 0;
}
/** The smallest EXIF block there is. It says nothing but which way is up. */
const onlyWayUp = (way: number) => Uint8Array.of(0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, way, 0, 0, 0, 0, 0, 0);

/** Where the picture of a JPEG ends. Phones hang more pictures and even short films behind it. */
function endOfScan(bytes: Bytes, from: number): number {
  let at = from;
  while (at + 1 < bytes.length) {
    const marker = bytes[at + 1];
    if (bytes[at] !== 0xff || marker === 0xff) at += 1;
    else if (marker === 0xd9) return at + 2;
    // A plain byte of the picture, or a mark inside it.
    else if (marker === 0 || (marker >= 0xd0 && marker <= 0xd7)) at += 2;
    else at += 2 + Math.max(2, ((bytes[at + 2] ?? 0) << 8) | (bytes[at + 3] ?? 0));
  }
  return bytes.length;
}

function bareJpeg(bytes: Bytes): Bytes {
  const head: Bytes[] = [];
  const rest: Bytes[] = [];
  let way = 0;
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff && bytes[at + 1] !== 0xda) {
    const marker = bytes[at + 1];
    if (marker === 0xff || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += marker === 0xff ? 1 : 2;
      continue;
    }
    const end = at + 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
    if (end < at + 4 || end > bytes.length) break;
    const data = bytes.subarray(at + 4, end);
    const says = (words: string) => text(data, 0, words.length) === words;
    // Of several notes the first one counts, as in browsers.
    if (marker === 0xe1 && says("Exif\0\0")) way ||= wayUp(data.subarray(6));
    if (marker === 0xe0) {
      // The JPEG's own header. A second one may hold a small copy of the picture.
      if (says("JFIF")) head.push(bytes.subarray(at, end));
    } else if (marker === 0xe2 ? says("ICC_PROFILE") : marker === 0xee ? says("Adobe") : marker !== 0xfe && (marker < 0xe1 || marker > 0xef)) rest.push(bytes.subarray(at, end));
    at = end;
  }
  const note = join([latin("Exif\0\0"), onlyWayUp(way)]);
  const turned = way > 1 ? [Uint8Array.of(0xff, 0xe1, 0, note.length + 2), note] : [];
  return join([bytes.subarray(0, 2), ...head, ...turned, ...rest, bytes.subarray(at, endOfScan(bytes, at))]);
}

function checksum(bytes: Bytes): number {
  let sum = 0xffffffff;
  for (const byte of bytes) {
    sum ^= byte;
    for (let bit = 0; bit < 8; bit += 1) sum = sum & 1 ? 0xedb88320 ^ (sum >>> 1) : sum >>> 1;
  }
  return (sum ^ 0xffffffff) >>> 0;
}

const pngParts = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "cHRM", "gAMA", "iCCP", "sBIT", "sRGB", "cICP", "mDCV", "cLLI", "bKGD", "hIST", "pHYs", "sPLT", "acTL", "fcTL", "fdAT"]);

function barePng(bytes: Bytes): Bytes {
  const view = viewOf(bytes);
  const parts: Bytes[] = [bytes.subarray(0, 8)];
  let way = 0;
  for (let at = 8; at + 12 <= bytes.length; ) {
    const end = at + 12 + view.getUint32(at);
    const kind = text(bytes, at + 4, 4);
    if (end > bytes.length) break;
    if (kind === "eXIf") way = wayUp(bytes.subarray(at + 8, end - 4));
    if (pngParts.has(kind)) parts.push(bytes.subarray(at, end));
    at = kind === "IEND" ? bytes.length : end;
  }
  if (way > 1) {
    const note = join([new Uint8Array(4), latin("eXIf"), onlyWayUp(way), new Uint8Array(4)]);
    viewOf(note).setUint32(0, note.length - 12);
    viewOf(note).setUint32(note.length - 4, checksum(note.subarray(4, -4)));
    parts.splice(2, 0, note);
  }
  return join(parts);
}

const webpParts = new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ANIM", "ANMF", "ICCP"]);

function bareWebp(bytes: Bytes): Bytes {
  const view = viewOf(bytes);
  const parts: Bytes[] = [bytes.subarray(0, 12)];
  let way = 0;
  for (let at = 12; at + 8 <= bytes.length; ) {
    const size = view.getUint32(at + 4, true);
    if (at + 8 + size > bytes.length) break;
    const end = Math.min(bytes.length, at + 8 + size + (size % 2));
    const kind = text(bytes, at, 4);
    // Some programs put the six letters of a JPEG in front of the block.
    if (kind === "EXIF") way = wayUp(bytes.subarray(at + (text(bytes, at + 8, 4) === "Exif" ? 14 : 8), at + 8 + size));
    if (webpParts.has(kind)) parts.push(bytes.subarray(at, end));
    at = end;
  }
  const extended = parts.length > 1 && text(parts[1], 0, 4) === "VP8X";
  const turned = way > 1 && extended;
  if (turned) parts.push(latin("EXIF"), Uint8Array.of(26, 0, 0, 0), onlyWayUp(way));
  const whole = join(parts);
  viewOf(whole).setUint32(4, whole.length - 8, true);
  // The first block has a flag for each kind of block: 0x08 EXIF, 0x04 XMP.
  if (extended) whole[20] = (whole[20] & ~0x0c) | (turned ? 0x08 : 0);
  return whole;
}

/** How often an animation runs, and what its colours mean. All other programs only leave notes. */
const gifPrograms = new Set(["NETSCAPE2.0", "ANIMEXTS1.0", "ICCRGBG1012"]);

function bareGif(bytes: Bytes): Bytes {
  const palette = (flags = 0) => (flags & 0x80 ? 3 << ((flags & 7) + 1) : 0);
  let at = 13 + palette(bytes[10]);
  const parts: Bytes[] = [bytes.subarray(0, at)];
  while (at < bytes.length) {
    const frame = bytes[at] === 0x2c;
    const kind = bytes[at] === 0x21 ? bytes[at + 1] : 0;
    if (!frame && ![0xf9, 0xfe, 0x01, 0xff].includes(kind)) break;
    let end = at + (frame ? 11 + palette(bytes[at + 9]) : 2);
    // The data comes in pieces of up to 255 bytes, each behind its length. An empty one ends it.
    while (bytes[end]) end += bytes[end] + 1;
    end += 1;
    if (end > bytes.length) break;
    if (kind === 0xff ? gifPrograms.has(text(bytes, at + 3, 11)) : kind !== 0xfe) parts.push(bytes.subarray(at, end));
    at = end;
  }
  // A file that was cut off ends in the middle of a frame. Browsers show the part that is there.
  return join([...parts, bytes[at] === 0x2c ? bytes.subarray(at) : Uint8Array.of(0x3b)]);
}

type Box = { kind: string; start: number; end: number };
function boxes(bytes: Bytes, from: number, to: number): Box[] {
  const view = viewOf(bytes);
  const found: Box[] = [];
  for (let at = from; at + 8 <= to; ) {
    const said = view.getUint32(at);
    const long = said === 1 && at + 16 <= to;
    const size = long ? Number(view.getBigUint64(at + 8)) : said || to - at;
    const head = long ? 16 : 8;
    if (size < head || at + size > to) break;
    found.push({ kind: text(bytes, at + 4, 4), start: at + head, end: at + size });
    at += size;
  }
  return found;
}

/** AVIF points at its parts by position, so the notes are blanked where they are. */
function bareAvif(bytes: Bytes): Bytes {
  const whole = join([bytes]);
  const view = viewOf(whole);
  const meta = boxes(whole, 0, whole.length).find(({ kind }) => kind === "meta");
  const inner = meta ? boxes(whole, meta.start + 4, meta.end) : [];
  const [names, places, data] = ["iinf", "iloc", "idat"].map((name) => inner.find(({ kind }) => kind === name));
  if (!names || !places) return whole;
  const notes = new Set<number>();
  for (const { kind, start, end } of boxes(whole, names.start + (whole[names.start] === 0 ? 6 : 8), names.end)) {
    if (kind !== "infe" || whole[start] < 2) continue;
    const at = start + (whole[start] === 2 ? 8 : 10);
    const type = text(whole, at, 4);
    if (type === "Exif" || (type === "mime" && text(whole, at + 4, end - at - 4).includes("rdf+xml"))) notes.add(whole[start] === 2 ? view.getUint16(start + 4) : view.getUint32(start + 4));
  }
  let at = places.start + 4;
  const read = (size: number) => {
    const value = size === 2 ? view.getUint16(at) : size === 4 ? view.getUint32(at) : size === 8 ? Number(view.getBigUint64(at)) : 0;
    at += size;
    return value;
  };
  const version = whole[places.start];
  const sizes = read(2);
  const [offset, length, base, index] = [sizes >> 12, (sizes >> 8) & 15, (sizes >> 4) & 15, version ? sizes & 15 : 0];
  const blank: [number, number][] = [];
  for (let left = read(version < 2 ? 2 : 4); left > 0; left -= 1) {
    const id = read(version < 2 ? 2 : 4);
    // 0 counts from the start of the file, 1 from the start of the data box.
    const from = version ? read(2) & 15 : 0;
    at += 2;
    const start = read(base) + (from === 1 ? (data?.start ?? 0) : 0);
    for (let pieces = read(2); pieces > 0; pieces -= 1) {
      read(index);
      const piece = start + read(offset);
      const end = piece + read(length);
      if (notes.has(id) && from < 2 && end <= whole.length) blank.push([piece, end]);
    }
  }
  for (const [start, end] of blank) whole.fill(0, start, end);
  return whole;
}

export function bare(bytes: Bytes): Bytes {
  if (bytes.length < 21) return bytes;
  const start = text(bytes, 0, 12);
  const clean = start.startsWith("\xff\xd8\xff") ? bareJpeg : start.startsWith("\x89PNG") ? barePng : /^RIFF[^]{4}WEBP/.test(start) ? bareWebp : start.startsWith("GIF8") ? bareGif : start.startsWith("ftyp", 4) ? bareAvif : null;
  try {
    return clean?.(bytes) ?? bytes;
  } catch {
    // Too damaged to be taken apart.
    return bytes;
  }
}

/** The same for a file. One with nothing to take out stays the very same. */
export async function bareFile(file: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const clean = bare(bytes);
  return clean.length === bytes.length && clean.every((byte, at) => byte === bytes[at]) ? file : new Blob([clean], { type: file.type });
}
