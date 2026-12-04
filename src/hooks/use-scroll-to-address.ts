import { useEffect } from "react"
import { useNavigationType } from "react-router"

import { pageReady } from "@/features/intro/intro"

/**
 * Where a page opens after a client-side link: at the section the address names, or at the top. Without
 * <ScrollRestoration /> (its inline script would need a CSP hash on every page) the router keeps the scroll position of
 * the page left behind. A load or a reload is the browser's to place, so only a link (a push) is handled. The top is
 * the same at once; a section is found once the page's fonts are in and the content above it has its final height.
 * Both jump: the smooth scrolling the stylesheet sets is for moving within a page, not for arriving at a new one.
 */
export function useScrollToAddress(page: string) {
  const navigation = useNavigationType()
  useEffect(() => {
    if (navigation !== "PUSH") return
    const id = decodeURIComponent(location.hash.slice(1))
    const top = () => window.scrollTo({ top: 0, behavior: "instant" })
    if (!id) {
      top()
      return
    }
    void pageReady().then(() => {
      const target = document.getElementById(id)
      if (target) target.scrollIntoView({ behavior: "instant" })
      else top()
    })
  }, [page, navigation])
}
