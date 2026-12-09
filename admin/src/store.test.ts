import { describe, expect, it } from "vitest"
import { sqlite } from "../test/sqlite"
import { createLink, dashboard } from "./store"

describe("createLink", () => {
  /** Random bytes that are always `byte` */
  const always = (byte: number) => (bytes: Uint8Array<ArrayBuffer>) => {
    bytes.fill(byte)
  }

  it("draws again for a byte that would favour the alphabet's first letters", async () => {
    const db = sqlite()
    const bytes = [255, 0, 1, 2, 3, 4, 5]
    const code = await createLink(db, "Acme", (out) => {
      out[0] = bytes.shift() ?? 0
    })
    expect(code).toBe("abcdef")
  })

  it("gives up after three codes that are all taken", async () => {
    const db = sqlite()
    expect(await createLink(db, "first", always(0))).toBe("aaaaaa")
    expect(await createLink(db, "second", always(0))).toBeNull()
    expect(db.raw.prepare("SELECT label FROM links").all()).toEqual([
      { label: "first" },
    ])
  })
})

describe("dashboard", () => {
  const SINCE = new Date("2026-11-09T12:00:00.000Z")
  /** A visit id: the table takes 36 characters, as the beacon's UUIDs have */
  const id = (letter: string) => letter.repeat(36)

  it("counts the visits since then, what they reached, where they came from and the cases they opened", async () => {
    const db = sqlite()
    db.raw.exec(`
      INSERT INTO links (id, code, label) VALUES (1, 'k3f9x2', 'Acme');
      INSERT INTO visits (id, link_id, started_at, organization, network, country, locale) VALUES
        ('${id("a")}', 1, '2026-12-08T09:00:00.000Z', 'Acme Corp', 'company', 'JP', 'ja'),
        ('${id("b")}', NULL, '2026-12-08T10:00:00.000Z', 'Acme Corp', 'company', 'TW', 'zh-TW'),
        ('${id("c")}', NULL, '2026-12-07T10:00:00.000Z', 'Beta Inc', 'company', 'TW', 'zh-TW'),
        ('${id("d")}', NULL, '2026-12-06T10:00:00.000Z', NULL, 'consumer', 'TW', NULL),
        ('${id("e")}', NULL, '2026-12-05T10:00:00.000Z', NULL, 'unknown', NULL, 'en-US'),
        ('${id("f")}', 1, '2026-11-09T11:59:59.999Z', 'Old Co', 'company', 'JP', 'ja');
      INSERT INTO events (visit_id, at, type, target, ms) VALUES
        ('${id("a")}', '2026-12-08T09:00:01.000Z', 'open', '/', NULL),
        ('${id("a")}', '2026-12-08T09:00:05.000Z', 'view', 'case/fovea', NULL),
        ('${id("a")}', '2026-12-08T09:02:05.000Z', 'leave', 'case/fovea', 120000),
        ('${id("a")}', '2026-12-08T09:03:00.000Z', 'download', 'ja', NULL),
        ('${id("a")}', '2026-12-08T09:03:10.000Z', 'download', 'en-US', NULL),
        ('${id("a")}', '2026-12-08T09:04:00.000Z', 'present', 'fovea', NULL),
        ('${id("b")}', '2026-12-08T10:00:05.000Z', 'view', 'p1', NULL),
        ('${id("b")}', '2026-12-08T10:00:10.000Z', 'leave', 'p1', 5000),
        ('${id("b")}', '2026-12-08T10:01:00.000Z', 'view', 'case/fovea', NULL),
        ('${id("b")}', '2026-12-08T10:02:00.000Z', 'leave', 'case/fovea', 60000),
        ('${id("b")}', '2026-12-08T10:03:00.000Z', 'view', 'case/atlas', NULL),
        ('${id("b")}', '2026-12-08T10:03:30.000Z', 'leave', 'case/atlas', 30000),
        ('${id("c")}', '2026-12-07T10:00:05.000Z', 'view', 'case/fovea', NULL),
        ('${id("c")}', '2026-12-07T11:00:05.000Z', 'leave', 'case/fovea', 3600000),
        ('${id("c")}', '2026-12-07T11:01:00.000Z', 'present', 'overview', NULL),
        ('${id("d")}', '2026-12-06T10:00:05.000Z', 'view', 'p2', NULL),
        ('${id("d")}', '2026-12-06T10:01:00.000Z', 'view', 'case/atlas', NULL),
        ('${id("d")}', '2026-12-06T10:01:50.000Z', 'leave', 'case/atlas', 50000),
        ('${id("f")}', '2026-11-09T12:00:01.000Z', 'view', 'case/fovea', NULL),
        ('${id("f")}', '2026-11-09T12:00:02.000Z', 'leave', 'case/fovea', 1000),
        ('${id("f")}', '2026-11-09T12:00:03.000Z', 'download', 'ja', NULL),
        ('${id("f")}', '2026-11-09T12:00:04.000Z', 'present', 'fovea', NULL);
      INSERT INTO messages (received_at, name, email, body) VALUES
        ('2026-11-09T11:59:59.999Z', 'Old', 'old@example.com', 'Hi'),
        ('2026-12-01T00:00:00.000Z', 'New', 'new@example.com', 'Hello');
    `)
    expect(await dashboard(db, SINCE)).toEqual({
      visits: 5,
      linked: 1,
      downloads: 2,
      messages: 1,
      reach: { works: 2, cases: 4, cv: 1 },
      networks: { company: 3, consumer: 1, unknown: 1 },
      companies: [
        { organization: "Acme Corp", visits: 2 },
        { organization: "Beta Inc", visits: 1 },
      ],
      languages: [
        { locale: "zh-TW", visits: 2 },
        { locale: "en-US", visits: 1 },
        { locale: "ja", visits: 1 },
        { locale: null, visits: 1 },
      ],
      cases: [
        // Three stays: the middle one, so the hour-long one does not pull it up
        { slug: "fovea", views: 3, median_ms: 120000, presents: 1 },
        // Two stays: the mean of both
        { slug: "atlas", views: 2, median_ms: 40000, presents: 0 },
        { slug: "overview", views: 0, median_ms: null, presents: 1 },
      ],
    })
  })

  it("is all zeros before anyone visits", async () => {
    expect(await dashboard(sqlite(), SINCE)).toEqual({
      visits: 0,
      linked: 0,
      downloads: 0,
      messages: 0,
      reach: { works: 0, cases: 0, cv: 0 },
      networks: { company: 0, consumer: 0, unknown: 0 },
      companies: [],
      languages: [],
      cases: [],
    })
  })
})
