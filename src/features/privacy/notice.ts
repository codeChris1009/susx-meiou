/**
 * The privacy notice (docs/cv-site-design.md §14): who runs the site and the visitor's rights, what the visit beacon
 * (features/tracking) records once a visitor from outside the EEA agrees, and the answer their browser keeps; what the
 * contact form (features/contact) keeps, what the API's Discord notices (api/src/meiou/kernel/notify.py) carry, and
 * the one mark the admin mode (features/admin/flag.ts) keeps in Alan's own tab, said plainly in the footer. The words are messages (privacy.* in src/i18n/messages), so every language says the same; this file
 * holds their order and the facts they quote. notice.test.ts holds every language to the code it describes. Change it
 * in the same commit as any change to what the beacon or the form sends or how long the API keeps it.
 */
import type { MessageKey } from "@/i18n/i18n"

export const RETENTION_DAYS = 180
/** Days a visit's details are kept; RETENTION in api/src/meiou/features/tracking/service.py, which a test reads */

export const MESSAGE_RETENTION_DAYS = 365
/** Days a contact message is kept; RETENTION in api/src/meiou/features/contact/service.py, which a test reads */

/** When the notice last changed, as YYYY-MM-DD; shown in the page's language */
export const UPDATED = "2026-12-22"

export interface NoticeSection {
  heading: MessageKey
  paragraphs: readonly MessageKey[]
}

export const notice = {
  title: "privacy.title",
  summary: "privacy.summary",
  open: "privacy.open",
  close: "privacy.close",
  updated: "privacy.updated",
  sections: [
    {
      heading: "privacy.controller.heading",
      paragraphs: ["privacy.controller.p1"],
    },
    {
      heading: "privacy.records.heading",
      paragraphs: [
        "privacy.records.p1",
        "privacy.records.p2",
        "privacy.records.p3",
      ],
    },
    {
      heading: "privacy.never.heading",
      paragraphs: ["privacy.never.p1", "privacy.never.p2", "privacy.never.p3"],
    },
    { heading: "privacy.kept.heading", paragraphs: ["privacy.kept.p1"] },
    {
      heading: "privacy.contact.heading",
      paragraphs: ["privacy.contact.p1", "privacy.contact.p2"],
    },
    {
      heading: "privacy.no.heading",
      paragraphs: ["privacy.no.p1", "privacy.no.p2"],
    },
    {
      heading: "privacy.rights.heading",
      paragraphs: ["privacy.rights.p1", "privacy.rights.p2"],
    },
    {
      heading: "privacy.who.heading",
      paragraphs: ["privacy.who.p1", "privacy.who.p2", "privacy.who.p3"],
    },
  ] satisfies readonly NoticeSection[],
} as const satisfies Record<string, MessageKey | readonly NoticeSection[]>
