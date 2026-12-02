import { createCn } from "cn/config"

import { theme } from "@/theme/tokens"

/**
 * Class merging that knows the theme's own scales: without them `text-label` reads as a text colour, and merging it
 * with `text-background` drops the size
 */
export const cn = createCn({
  extend: {
    theme: {
      text: Object.keys(theme.text),
      tracking: Object.keys(theme.tracking),
      shadow: Object.keys(theme.shadow),
      radius: Object.keys(theme.radius),
      spacing: Object.keys(theme.spacing),
    },
  },
})
