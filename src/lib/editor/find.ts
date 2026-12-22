export type FindOptions = { caseSensitive: boolean; wholeWord: boolean; regex: boolean };
export type Match = { from: number; to: number };
export type FindResult = { matches: Match[]; error: string | null; truncated: boolean };

export const MAX_MATCHES = 5000;
const EMPTY: FindResult = { matches: [], error: null, truncated: false };

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildPattern(query: string, options: FindOptions): RegExp {
  let source = options.regex ? query : escapeRegExp(query);
  if (options.wholeWord) source = `(?<![\\p{L}\\p{N}_])(?:${source})(?![\\p{L}\\p{N}_])`;
  return new RegExp(source, `gmu${options.caseSensitive ? "" : "i"}`);
}

export function findMatches(text: string, query: string, options: FindOptions): FindResult {
  if (!query) return EMPTY;
  let pattern: RegExp;
  try {
    pattern = buildPattern(query, options);
  } catch (error) {
    return { matches: [], error: error instanceof Error ? error.message.replace(/^Invalid regular expression: /, "") : "Invalid pattern", truncated: false };
  }
  const matches: Match[] = [];
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(text)) !== null) {
    if (match[0].length === 0) {
      // With the u flag an index inside a surrogate pair is moved back to its start, so +1 before an
      // emoji found the same empty match for ever. Step over the whole character.
      pattern.lastIndex += (text.codePointAt(pattern.lastIndex) ?? 0) > 0xffff ? 2 : 1;
      continue;
    }
    matches.push({ from: match.index, to: match.index + match[0].length });
    if (matches.length >= MAX_MATCHES) return { matches, error: null, truncated: true };
  }
  return { matches, error: null, truncated: false };
}

/** The text that replaces one match. In regex mode `$1`, `$&` and friends are expanded. */
export function replacementFor(text: string, match: Match, query: string, replacement: string, options: FindOptions): string {
  if (!options.regex) return replacement;
  // Run the pattern on the whole text at the match position, so that lookbehind and lookahead still see
  // their surroundings, then cut the new text out.
  const pattern = new RegExp(buildPattern(query, options).source, `myu${options.caseSensitive ? "" : "i"}`);
  pattern.lastIndex = match.from;
  const out = text.replace(pattern, replacement);
  return out.slice(match.from, out.length - (text.length - match.to));
}

export function replaceAll(text: string, query: string, replacement: string, options: FindOptions): string {
  const pattern = buildPattern(query, options);
  if (!options.regex) return text.replace(pattern, () => replacement);
  // Empty matches are not highlighted or counted, so they are not replaced either.
  let empty = false;
  text.replace(pattern, (found) => {
    if (found.length === 0) empty = true;
    return found;
  });
  if (!empty) return text.replace(pattern, replacement);
  let out = "";
  let last = 0;
  for (const match of findMatches(text, query, options).matches) {
    out += text.slice(last, match.from) + replacementFor(text, match, query, replacement, options);
    last = match.to;
  }
  return out + text.slice(last);
}
