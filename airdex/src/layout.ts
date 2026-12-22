export type Paper = "A4" | "LETTER";
export const mm = 72 / 25.4;
export function layout(paper: Paper, back = false) {
  const [width, height] = paper === "A4" ? [210, 297] : [215.9, 279.4];
  const slots = Array.from({ length: 9 }, (_, i) => ({
    x: (width - 201) / 2 + 67 * (back ? 2 - (i % 3) : i % 3),
    y: (height - 276) / 2 + 92 * (2 - Math.floor(i / 3)),
    w: 67,
    h: 92,
    bleed: 2,
  }));
  return { width, height, slots };
}
