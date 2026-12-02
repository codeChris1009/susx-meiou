import { useCallback } from "react"

/*
 * One observer for the whole page: each element is revealed once, the first time a sliver of it scrolls into view,
 * then unobserved. The bottom margin starts the transition just before the element is fully on screen, so it is
 * settling rather than starting when the eye arrives.
 */
let observer: IntersectionObserver | null = null

function shared(): IntersectionObserver {
  observer ??= new IntersectionObserver(
    (entries, self) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.setAttribute("data-revealed", "")
        self.unobserve(entry.target)
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
  )
  return observer
}

/**
 * Ref callback: pair with the `reveal` (or `reveal-rule`) class. `delayMs` staggers the reveal. It goes in through
 * the CSSOM, not a `style` prop: the prerender would write a style attribute into the HTML, which is inline style,
 * and the Content-Security-Policy (style-src 'self') blocks that, while a property set from script is allowed
 */
export function useReveal<T extends Element & ElementCSSInlineStyle>(
  delayMs = 0
) {
  return useCallback(
    (node: T | null) => {
      if (!node) return
      if (delayMs) node.style.setProperty("--reveal-delay", `${delayMs}ms`)
      const io = shared()
      io.observe(node)
      return () => io.unobserve(node)
    },
    [delayMs]
  )
}
