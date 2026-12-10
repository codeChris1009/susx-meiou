import { describe, expect, it } from "vitest"

import {
  duration,
  eventLabel,
  explain,
  picturesNote,
  publishNote,
  needsSignIn,
  networkLabel,
  refusalText,
  share,
  when,
} from "./format"

describe("the admin mode's formats", () => {
  it("says how the latest picture run stands", () => {
    expect(picturesNote("running", false)?.link).toBe("看進度")
    expect(picturesNote("failed", false)?.link).toBe("看紀錄")
    expect(picturesNote("succeeded", true)?.link).toBe("看紀錄")
    // One that succeeded before the panel opened, the weekly ones among them, is old news
    expect(picturesNote("succeeded", false)).toBeNull()
  })

  it("says how the latest publish stands", () => {
    expect(publishNote("running", false)).toEqual({
      text: "發布進行中，成功後草稿會清掉",
      link: "看進度",
    })
    expect(publishNote("failed", false)).toEqual({
      text: "上次發布沒有成功",
      link: "看紀錄",
    })
    expect(publishNote("succeeded", true)).toEqual({
      text: "發布完成，重新整理就是新內容",
      link: "看紀錄",
    })
    // One that succeeded before the panel opened is old news
    expect(publishNote("succeeded", false)).toBeNull()
  })

  it("shows a time as a date and a 24-hour clock in the given zone", () => {
    expect(when("2026-12-09T12:05:00.000Z", "Asia/Taipei")).toBe(
      "2026-12-09 20:05"
    )
    expect(when("2026-12-09T16:00:00.000Z", "Asia/Taipei")).toBe(
      "2026-12-10 00:00"
    )
    expect(when("not a time")).toBe("not a time")
  })

  it("says how long a page stayed open", () => {
    expect(duration(400)).toBe("不到 1 秒")
    expect(duration(45_000)).toBe("45 秒")
    expect(duration(125_000)).toBe("2 分 05 秒")
    expect(duration(3_720_000)).toBe("1 小時 02 分")
  })

  it("gives a share as a whole percentage that never rounds a few to none or all", () => {
    expect(share(12, 25)).toBe("48%")
    expect(share(1, 400)).toBe("<1%")
    expect(share(399, 400)).toBe(">99%")
    expect(share(0, 25)).toBe("0%")
    expect(share(25, 25)).toBe("100%")
    expect(share(0, 0)).toBe("0%")
  })

  it("names events and networks, and passes on what it does not know", () => {
    expect(eventLabel("download")).toBe("下載 CV")
    expect(eventLabel("dance")).toBe("dance")
    expect(networkLabel("company")).toBe("公司網路")
    expect(networkLabel("satellite")).toBe("satellite")
  })

  it("explains a failure, and when signing in again could fix it", () => {
    expect(explain({ kind: "status", status: 503 })).toContain("D1")
    expect(explain({ kind: "status", status: 418 })).toBe(
      "meiou-admin 回應 418"
    )
    expect(needsSignIn({ kind: "network" })).toBe(true)
    expect(needsSignIn({ kind: "status", status: 401 })).toBe(true)
    expect(needsSignIn({ kind: "status", status: 503 })).toBe(false)
    expect(needsSignIn({ kind: "shape" })).toBe(false)
    expect(needsSignIn({ kind: "refused", refusal: "empty" })).toBe(false)
  })

  it("says why a draft cannot be saved, and passes on a reason it does not know", () => {
    expect(explain({ kind: "refused", refusal: "placeholders" })).toBe(
      refusalText("placeholders")
    )
    expect(refusalText("length")).toBe("不能超過 4,000 字")
    expect(refusalText("period")).toContain("U+3002")
    expect(refusalText("nothing")).toContain("沒有草稿")
    expect(explain({ kind: "status", status: 502 })).toContain("GitHub")
    expect(refusalText("toString")).toBe("meiou-admin 不收這個草稿（toString）")
    expect(refusalText("tone")).toBe("meiou-admin 不收這個草稿（tone）")
  })
})
