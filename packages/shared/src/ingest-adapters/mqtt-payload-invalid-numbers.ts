/**
 * `invalidNumbers: "null"` (ADR 0116 Amendment 1 decision 4, `F4.425`).
 *
 * Some controllers print numbers JSON does not allow: `-nan` for a value that
 * cannot be computed, and `2199023255552.` for one cut after its point. This
 * reads the text once and writes `null` for those tokens, **outside strings
 * only**; everything else is copied as it is, so any other syntax error still
 * fails the second parse. The caller tries `JSON.parse` first and calls this
 * only when it fails, so a valid message never reaches it.
 *
 * Linear in the text: each character is read once by the outer scan and once
 * by the test of the token it belongs to. No expression here can backtrack.
 */

const NOT_A_NUMBER = new Set(["nan", "inf", "infinity"]);
/** The longest token {@link NOT_A_NUMBER} can match, sign included. */
const NOT_A_NUMBER_MAX = "-infinity".length;
/** A JSON integer part that ends at its decimal point. */
const CUT_NUMBER = /^-?(?:0|[1-9][0-9]*)\.$/;

const QUOTE = 0x22;
const BACKSLASH = 0x5c;

/** Letters, digits, `+`, `-`, `.` and `_`: what a bare token is made of. */
function isTokenChar(code: number): boolean {
  return (
    (code >= 0x30 && code <= 0x39) ||
    (code >= 0x41 && code <= 0x5a) ||
    (code >= 0x61 && code <= 0x7a) ||
    code === 0x2b ||
    code === 0x2d ||
    code === 0x2e ||
    code === 0x5f
  );
}

function isInvalidNumber(token: string): boolean {
  if (token.endsWith(".")) {
    return CUT_NUMBER.test(token);
  }
  if (token.length > NOT_A_NUMBER_MAX) {
    return false;
  }
  const signed = token.startsWith("-") || token.startsWith("+");
  return NOT_A_NUMBER.has((signed ? token.slice(1) : token).toLowerCase());
}

/** The index after the string that opens at `start` (the text's end when it never closes). */
function afterString(text: string, start: number): number {
  let i = start + 1;
  while (i < text.length) {
    const code = text.charCodeAt(i);
    if (code === QUOTE) {
      return i + 1;
    }
    i += code === BACKSLASH ? 2 : 1;
  }
  return text.length;
}

/** The text with each invalid number outside a string replaced by `null`. */
export function nullInvalidNumbers(text: string): string {
  const parts: string[] = [];
  let copied = 0;
  let i = 0;
  while (i < text.length) {
    const code = text.charCodeAt(i);
    if (code === QUOTE) {
      i = afterString(text, i);
      continue;
    }
    if (!isTokenChar(code)) {
      i += 1;
      continue;
    }
    const start = i;
    while (i < text.length && isTokenChar(text.charCodeAt(i))) {
      i += 1;
    }
    if (isInvalidNumber(text.slice(start, i))) {
      parts.push(text.slice(copied, start), "null");
      copied = i;
    }
  }
  parts.push(text.slice(copied));
  return parts.join("");
}
