/** A query parameter as Next.js hands it over: repeated keys arrive as an array, and the first one wins. */
export function firstParam(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}
