/** Plain data and relative imports only: react-router.config.ts and scripts/cv-pdf.ts read it */
import { type Locale, pathOf } from "../../i18n/locales.ts"
import { site } from "../../site.ts"

/** Where the printable CV lives in a language: `/cv/`, `/zh-TW/cv/` */
export const cvPath = (tag: Locale) => `${pathOf(tag)}cv/`

/** The CV's PDF in a language, printed from cvPath at build (scripts/cv-pdf.ts): `/cv/Alan-Su-CV-en-US.pdf` */
export const cvPdf = (tag: Locale) =>
  `/cv/${site.name.replaceAll(" ", "-")}-CV-${tag}.pdf`
