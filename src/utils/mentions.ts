// src/utils/mentions.ts
// @handle mention parsing for comments and announcements (#1244).

/** Most distinct mentions a single post may carry. */
export const MAX_MENTIONS_PER_POST = 10;

// A handle is 3 to 30 letters, digits or underscores. It must start the text or follow a character
// that cannot belong to a word, so "me@example.com" is not a mention, and it must end at a
// non-word character, so a 31 character run is rejected instead of being cut short.
const MENTION_SOURCE = '(^|[^A-Za-z0-9_@])@([A-Za-z0-9_]{3,30})(?![A-Za-z0-9_])';

/**
 * Replaces every code span with a space so a mention written inside one is never seen.
 *
 * A code span opens with a run of backticks and closes at the next run of exactly the same length,
 * which covers inline `code` and fenced blocks. A run with no matching close is ordinary text.
 */
function stripCodeSpans(text: string): string {
   let out = '';
   let index = 0;

   while (index < text.length) {
      if (text.charAt(index) !== '`') {
         out += text.charAt(index);
         index += 1;
         continue;
      }

      let runEnd = index;
      while (runEnd < text.length && text.charAt(runEnd) === '`') runEnd += 1;
      const fenceLength = runEnd - index;

      let close = -1;
      let scan = runEnd;
      while (scan < text.length) {
         if (text.charAt(scan) !== '`') {
            scan += 1;
            continue;
         }
         let scanEnd = scan;
         while (scanEnd < text.length && text.charAt(scanEnd) === '`') scanEnd += 1;
         if (scanEnd - scan === fenceLength) {
            close = scanEnd;
            break;
         }
         scan = scanEnd;
      }

      if (close === -1) {
         out += text.slice(index, runEnd);
         index = runEnd;
      } else {
         out += ' ';
         index = close;
      }
   }

   return out;
}

/**
 * Extracts the @handles mentioned in `text`, lower-cased, without duplicates, in order of first
 * appearance. Mentions inside code spans are ignored.
 */
export function parseMentions(text: string): string[] {
   if (typeof text !== 'string' || text.length === 0) return [];

   const visible = stripCodeSpans(text);
   const pattern = new RegExp(MENTION_SOURCE, 'g');
   const seen = new Set<string>();
   const handles: string[] = [];

   for (let match = pattern.exec(visible); match !== null; match = pattern.exec(visible)) {
      const handle = (match[2] ?? '').toLowerCase();
      if (handle && !seen.has(handle)) {
         seen.add(handle);
         handles.push(handle);
      }
   }

   return handles;
}
