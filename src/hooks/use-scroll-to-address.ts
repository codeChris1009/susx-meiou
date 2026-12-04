import { useEffect } from "react"
import { useNavigationType } from "react-router"

import { pageReady } from "@/features/intro/intro"

/**
 * Where a page opens after a client-side link: at the section the address names, or at the top. Without
 * <ScrollRestoration /> (its inline script would need a CSP hash on every page) the router keeps the scroll position of
 * the page left behind. A load or a reload is the browser's to place, so only a link (a push) is handled, once the
 * page's fonts are in and the content above the section has its final height.
 */
export function useScrollToAddress(page: string) {
  const navigation = useNavigationType()
  useEffect(() => {
    if (navigation !== "PUSH") return
    const id = decodeURIComponent(location.hash.slice(1))
    void pageReady().then(() => {
      const target = id ? document.getElementById(id) : null
      if (target) target.scrollIntoView()
      else window.scrollTo(0, 0)
    })
  }, [page, navigation])
}
