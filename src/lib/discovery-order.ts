/** Stable per-visit ranking: refreshed data and filters retain each route's place. */
export function discoveryRank(id: string, seed: number) {
  let value = seed >>> 0;
  for (let i = 0; i < id.length; i++) {
    value = Math.imul(value ^ id.charCodeAt(i), 16777619);
  }
  value ^= value >>> 16;
  value = Math.imul(value, 0x45d9f3b);
  return (value ^ (value >>> 16)) >>> 0;
}
