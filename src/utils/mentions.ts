// src/utils/mentions.ts
const HANDLE_RE = /@([a-z0-9_]{3,30})/g;
const CODE_SPAN_RE = /(`{1,3})[\s\S]*?\1/g;
export const MAX_MENTIONS = 10;

export function parseMentions(text: string): string[] {
  if (!text) return [];
  const stripped = text.replace(CODE_SPAN_RE, ' ');
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of stripped.matchAll(HANDLE_RE)) {
    const h = m[1].toLowerCase();
    if (!seen.has(h)) { seen.add(h); out.push(h); }
    if (out.length >= MAX_MENTIONS) break;
  }
  return out;
}

export class TooManyMentionsError extends Error {
  constructor() { super(`At most ${MAX_MENTIONS} mentions per post are allowed.`); }
  readonly status = 400;
}
