/**
 * Sizes and splits a serialized value the way Chrome charges it against the
 * per-item sync quota: not by characters but by UTF-8 bytes, after the string
 * has been JSON-encoded once more to be stored — so a quote costs two bytes, a
 * Cyrillic letter two and an emoji four. Chrome also writes every `<` and
 * Unicode line separator as a six-byte escape.
 */

const encoder = new TextEncoder();

function storedBytes(char) {
  if (/[<\u2028\u2029]/.test(char)) {
    return 6;
  }
  return encoder.encode(JSON.stringify(char)).length - 2; // minus its quotes
}

/**
 * Splits `serialized` into pieces of at most `maxBytes` stored bytes, always
 * between whole characters so no emoji is cut in half.
 */
export function splitIntoChunks(serialized, maxBytes) {
  const chunks = [];
  let chunk = '';
  let size = 0;

  for (const char of serialized) {
    const bytes = storedBytes(char);
    if (size + bytes > maxBytes) {
      chunks.push(chunk);
      chunk = '';
      size = 0;
    }
    chunk += char;
    size += bytes;
  }

  chunks.push(chunk);
  return chunks;
}
