import { LIMITS } from '../constants.js';

const MAX_CHARS = LIMITS.MAX_TOOL_OUTPUT_CHARS;

/** Cuts a tool's output to what the model may be given, saying how much went. */
export function clamp(text, maxChars = MAX_CHARS) {
  const limit = Math.min(Number(maxChars) || MAX_CHARS, MAX_CHARS);
  if (text.length <= limit) {
    return text;
  }
  return `${text.slice(0, limit)}\n\n[truncated — ${text.length - limit} more characters]`;
}
