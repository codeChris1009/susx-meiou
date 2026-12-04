// Runs before first paint. `js` arms the scroll reveals (a no-JS visit shows everything); the theme class uses the
// same storage key and rules as src/components/theme-provider.tsx
document.documentElement.classList.add("js")
// Raises the entry loader (src/features/intro). A no-JS visit never sees it, and neither does a visitor coming from
// another page of this site (a language switch, say), who has passed it already, nor one opening a case study, the
// slides or the CV, who came to read or present them. The referrer tells, not storage: the privacy notice promises the browser
// keeps nothing but the theme
if (
  !document.referrer.startsWith(`${location.origin}/`) &&
  !/\/(work|present|cv)\//.test(location.pathname)
)
  document.documentElement.dataset.intro = ""
try {
  const stored = localStorage.getItem("theme")
  const dark =
    stored === "dark" ||
    (stored !== "light" && matchMedia("(prefers-color-scheme: dark)").matches)
  document.documentElement.classList.add(dark ? "dark" : "light")
} catch {
  // Storage can be blocked (private mode); the provider applies the theme after mount
}
