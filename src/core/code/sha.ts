/**
 * Commit id comparison. Bitbucket PR payloads carry 12-character hashes while push payloads
 * carry full 40-character ones, so two ids match when one is a prefix of the other (7+ chars). Pure.
 */
export function shaMatch(a: string, b: string): boolean {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  if (x === y) return true;
  if (Math.min(x.length, y.length) < 7) return false;
  return x.startsWith(y) || y.startsWith(x);
}
