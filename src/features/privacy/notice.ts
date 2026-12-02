/**
 * The privacy notice (docs/cv-site-design.md §14): what the visit beacon (features/tracking) records, said plainly in
 * the footer. Kept as data, so the i18n work can move it into message files and the tests can hold it to the code it
 * describes. Change it in the same commit as any change to what the beacon sends or how long the API keeps it.
 */

export const RETENTION_DAYS = 180
/** Days a visit's details are kept; RETENTION in api/src/meiou/features/tracking/service.py, which a test reads */

export interface NoticeSection {
  heading: string
  paragraphs: readonly string[]
}

export const notice = {
  title: "Privacy",
  summary:
    "No cookies, no IP addresses. A visit records which works you open, and the name of the network you came from.",
  open: "Read the notice",
  close: "Close the notice",
  updated: "Last updated December 2, 2026",
  sections: [
    {
      heading: "What a visit records",
      paragraphs: [
        "When the page loads, and when you open or close a work, the page sends a short note to this site's API: what happened, which page or work, how long a work stayed open, and your browser's language.",
        "Cloudflare, which serves the site, adds your country and the name of the organization that runs the network you are on: a company, a university or an internet provider. The API notes whether that name looks like a company's.",
        "If you came through a link Alan sent with an application, the note carries the link's code, so he can see that the application was read. The page takes the code off the address bar at once, so a link you pass on carries none.",
      ],
    },
    {
      heading: "What it never records",
      paragraphs: [
        "No cookies, and nothing kept in your browser. A visit is a random number the page makes when it loads and forgets when you leave, so two visits cannot be linked to each other or to you.",
        "No IP address, no device fingerprint, and no third-party analytics or advertising.",
      ],
    },
    {
      heading: "How long it is kept",
      paragraphs: [
        `A visit's details are deleted after ${RETENTION_DAYS} days. Before that, they are added to monthly totals by network type, country and language, which hold no organization name and no time finer than the month, and are kept.`,
      ],
    },
    {
      heading: "Saying no",
      paragraphs: [
        "With Do Not Track or Global Privacy Control turned on in your browser, the page sends nothing, and the API discards anything that arrives with either signal.",
      ],
    },
    {
      heading: "Who sees it",
      paragraphs: [
        "Only Alan, to learn whether his applications are read and which works interest people. It is stored with Cloudflare, and it is never sold, shared or used for advertising.",
      ],
    },
  ] satisfies readonly NoticeSection[],
} as const
