/** Most flats that can be added in one go. */
export const MAX_FLATS_AT_ONCE = 50;

/** "101-104, 201, G1-G3" → 101, 102, 103, 104, 201, G1, G2, G3. */
export function parseFlatNumbers(text: string): { flats: string[]; error: string } {
  const flats = new Set<string>();
  const wrong = (error: string) => ({ flats: [], error });

  for (const part of text.toUpperCase().split(/[,\n]/).map((p) => p.trim()).filter(Boolean)) {
    // The same letters on both sides: G1-G3, A-101 - A-104. "101 to 104" also works.
    const range = part.match(/^(\D*)(\d+)\s*(?:-|–|TO)\s*(\D*)(\d+)$/);
    if (!range) {
      if (part.length > 50) return wrong('A flat number can have not more than 50 characters.');
      flats.add(part);
      continue;
    }
    const [, before, from, beforeEnd, to] = range;
    if (beforeEnd && beforeEnd.trim() !== before.trim()) return wrong(`"${part}" starts with two different letters. Write them separately.`);
    const count = Number(to) - Number(from) + 1;
    if (count < 1) return wrong(`In "${part}", the second number must be higher.`);
    if (count > MAX_FLATS_AT_ONCE) return wrong(`"${part}" is ${count} flats. Add not more than ${MAX_FLATS_AT_ONCE} together.`);
    for (let n = Number(from); n <= Number(to); n++) flats.add(before.trim() + String(n).padStart(from.length, '0'));
  }

  if (flats.size > MAX_FLATS_AT_ONCE) return wrong(`Add not more than ${MAX_FLATS_AT_ONCE} flats together.`);
  return { flats: [...flats], error: '' };
}
