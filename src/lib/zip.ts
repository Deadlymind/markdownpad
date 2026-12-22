/**
 * ZIP files, as far as a set of texts needs them. They are written as they are, without being squeezed,
 * and read either way.
 */

type Bytes = Uint8Array<ArrayBuffer>;
/** A file to put in. Its folders are part of its name: "Work/Minutes.md". */
export type Loose = { name: string; bytes: Bytes; at: number };
/** A file found inside. It is unpacked only when it is asked for. */
export type Packed = { name: string; size: number; at: number; read: () => Promise<Bytes> };

/** What the parts of a ZIP file begin with. */
const FILE = 0x04034b50;
const LISTED = 0x02014b50;
const END = 0x06054b50;

const table = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? (value >>> 1) ^ 0xedb88320 : value >>> 1;
  return value;
});

/** The sum by which others can tell that nothing was lost on the way (CRC-32). */
export function checksum(bytes: Uint8Array): number {
  let sum = 0xffffffff;
  for (const byte of bytes) sum = table[(sum ^ byte) & 0xff] ^ (sum >>> 8);
  return (sum ^ 0xffffffff) >>> 0;
}

/** Numbers of two or four bytes, one behind the other, the small end first. */
function numbers(...fields: readonly (readonly [value: number, length: 2 | 4])[]): Bytes {
  const view = new DataView(new ArrayBuffer(fields.reduce((sum, [, length]) => sum + length, 0)));
  let at = 0;
  for (const [value, length] of fields) {
    if (length === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += length;
  }
  return new Uint8Array(view.buffer);
}

/** Moments are kept as DOS did: in two numbers, by the clock on the wall, to two seconds. */
function toDos(at: number): { time: number; day: number } {
  const date = new Date(at);
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    day: (Math.max(0, date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  };
}
const fromDos = (time: number, day: number): number => new Date(1980 + (day >> 9), ((day >> 5) & 15) - 1, day & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2).getTime();

export function zip(files: readonly Loose[]): Blob {
  const parts: Bytes[] = [];
  const list: Bytes[] = [];
  let at = 0;
  for (const { name, bytes, at: moment } of files) {
    const label = new TextEncoder().encode(name);
    const { time, day } = toDos(moment);
    // For version 2.0, with its name in UTF-8, not squeezed.
    const facts = numbers([20, 2], [0x800, 2], [0, 2], [time, 2], [day, 2], [checksum(bytes), 4], [bytes.length, 4], [bytes.length, 4], [label.length, 2], [0, 2]);
    parts.push(numbers([FILE, 4]), facts, label, bytes);
    list.push(numbers([LISTED, 4], [20, 2]), facts, numbers([0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), label);
    at += 4 + facts.length + label.length + bytes.length;
  }
  const length = list.reduce((sum, part) => sum + part.length, 0);
  return new Blob([...parts, ...list, numbers([END, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [length, 4], [at, 4], [0, 2])], { type: "application/zip" });
}

/** The upper half of the letters of DOS, in which older programs write the names of files. */
const DOS = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0";

function nameOf(bytes: Uint8Array): string {
  let name: string;
  try {
    name = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    name = Array.from(bytes, (byte) => (byte < 128 ? String.fromCharCode(byte) : DOS[byte - 128])).join("");
  }
  // Windows has been known to write its own kind of slash.
  return name.replaceAll("\\", "/");
}

async function inflate(squeezed: Bytes, size: number): Promise<Bytes> {
  const out = new Uint8Array(size);
  let at = 0;
  const reader = new Blob([squeezed]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    // More than was announced does not fit in, and that is an error.
    out.set(part.value, at);
    at += part.value.length;
  }
  if (at !== size) throw new Error("A damaged ZIP file");
  return out;
}

/** What is inside, folders left out. Throws when this is no ZIP file, or a damaged one. */
export function contentsOf(file: Bytes): Packed[] {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const two = (at: number) => view.getUint16(at, true);
  const four = (at: number) => view.getUint32(at, true);
  // The list of contents closes the file. Only a comment can stand behind it, and that is short.
  const first = Math.max(0, file.length - 22 - 0xffff);
  let end = file.length - 22;
  while (end >= first && four(end) !== END) end--;
  if (end < first) throw new Error("Not a ZIP file");
  const found: Packed[] = [];
  let at = four(end + 16);
  for (let left = two(end + 10); left > 0; left--) {
    if (four(at) !== LISTED) throw new Error("A damaged ZIP file");
    const [locked, method, length, size, start] = [two(at + 8) & 1, two(at + 10), four(at + 20), four(at + 24), four(at + 42)];
    const name = nameOf(file.subarray(at + 46, at + 46 + two(at + 28)));
    const moment = fromDos(two(at + 12), two(at + 14));
    at += 46 + two(at + 28) + two(at + 30) + two(at + 32);
    if (name.endsWith("/")) continue;
    const read = async (): Promise<Bytes> => {
      // The file says once more how long its name is, and how much else stands before it begins.
      const from = start + 30 + two(start + 26) + two(start + 28);
      const bytes = file.subarray(from, from + length);
      if (locked || (method !== 0 && method !== 8)) throw new Error("This file cannot be unpacked");
      return method === 0 ? bytes : inflate(bytes, size);
    };
    found.push({ name, size, at: moment, read });
  }
  return found;
}
