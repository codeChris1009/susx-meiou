import { StrictMode } from "react"
import { createRoot } from "react-dom/client"

import "./index.css"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { pageReady, startIntro } from "@/features/intro/intro"
import { startVisit } from "@/features/tracking/beacon"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* No transition-blocking <style> injection on theme change: the CSP (public/_headers) forbids inline styles */}
    <ThemeProvider disableTransitionOnChange={false}>
      <App />
    </ThemeProvider>
  </StrictMode>
)

startIntro(pageReady())
startVisit()
