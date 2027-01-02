// The code as a barcode (Code 39) that any hand scanner in a lab reads. Each character is
// nine bars and gaps, and the wide ones are marked with a 1.
const SHAPES = Object.fromEntries(`0 000110100 1 100100001 2 001100001 3 101100000 4 000110001 5 100110000 6 001110000 7 000100101 8 100100100 9 001100100
A 100001001 B 001001001 C 101001000 D 000011001 E 100011000 F 001011000 G 000001101 H 100001100 I 001001100 J 000011100 K 100000011 L 001000011 M 101000010
N 000010011 O 100010010 P 001010010 Q 000000111 R 100000110 S 001000110 T 000010110 U 110000001 V 011000001 W 111000000 X 010010001 Y 110010000 Z 011010000 * 010010100`.split(/\s+/).reduce((pairs, word, i, all) => i % 2 ? [...pairs, [all[i - 1], word]] : pairs, []));

/** Where the dark bars are, as [from, width], and how wide the whole thing is. */
export function bars(code) {
  const dark = [];
  let at = 0;
  for (const letter of `*${code}*`) {
    [...SHAPES[letter]].forEach((wide, i) => { const width = wide === "1" ? 3 : 1; if (i % 2 === 0) dark.push([at, width]); at += width; });
    at += 1;
  }
  return { dark, width: at - 1 };
}
export function barcode(code) {
  const { dark, width } = bars(code);
  return `<svg viewBox="0 0 ${width} 30" preserveAspectRatio="none" shape-rendering="crispEdges"><path d="${dark.map(([x, w]) => `M${x} 0h${w}v30h-${w}z`).join("")}"/></svg>`;
}
