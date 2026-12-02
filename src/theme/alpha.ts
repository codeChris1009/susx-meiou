/** A hex colour (#rrggbb, or #rrggbbaa with its own alpha) at `alpha` opacity, for canvas gradients */
export function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace("#", "")
  const [r, g, b] = [0, 2, 4].map((at) => parseInt(h.slice(at, at + 2), 16))
  const own = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
  return `rgba(${r}, ${g}, ${b}, ${(alpha * own).toFixed(3)})`
}
