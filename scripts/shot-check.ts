/**
 * Whether a capture shows nothing. A scene that never drew (WebGL without a GPU, a page still loading) is one flat
 * colour, and keeping the picture taken before beats replacing it with that
 */

/** The least spread of lightness, as a standard deviation on 0–255, that counts as something drawn */
const DRAWN = 3

/** `rgba` is the picture scaled down, four numbers a pixel */
export function isBlank(rgba: readonly number[]): boolean {
  let sum = 0
  let squares = 0
  for (let i = 0; i < rgba.length; i += 4) {
    const light =
      0.2126 * rgba[i]! + 0.7152 * rgba[i + 1]! + 0.0722 * rgba[i + 2]!
    sum += light
    squares += light * light
  }
  const pixels = rgba.length / 4
  return squares / pixels - (sum / pixels) ** 2 < DRAWN ** 2
}
