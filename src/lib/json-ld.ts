// File: src/lib/json-ld.ts
// Purpose: Safe serialisation for JSON-LD <script> tags. JSON.stringify alone does not escape
// "<", so user text such as "</script><script>…" would break out of the tag and execute.

export function jsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
