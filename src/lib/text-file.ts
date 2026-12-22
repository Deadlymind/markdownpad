/**
 * The text of a file. A mark at its start tells UTF-16, and what is not valid UTF-8 most likely comes from an
 * older Windows program. Null when it is no text at all, but a PDF or an archive, for example.
 */
export function textOf(bytes: Uint8Array): string | null {
  const text = decode(bytes);
  return text.includes("\0") ? null : text.replace(/\r\n?/g, "\n");
}

function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}
