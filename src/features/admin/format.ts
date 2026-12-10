/**
 * The admin mode's words and formats. Its interface is Traditional Chinese only, outside the site's i18n
 * (docs/cv-site-design.md §7), and it shows times in the browser's own time zone.
 */
import { type Flaw, TEXT_LENGTH } from "@/i18n/text"
import { pad } from "@/lib/format"

import type { Failure, Run } from "./api"

/** "2026-12-09 20:15" in `timeZone`, the browser's when left out; the text as given when it is not a time */
export function when(iso: string, timeZone?: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const parts = new Map(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value])
  )
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.get(type) ?? ""
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`
}

/** How long a page stayed open: "45 秒", "2 分 05 秒", "1 小時 02 分" */
export function duration(ms: number): string {
  const seconds = Math.round(ms / 1000)
  if (seconds < 1) return "不到 1 秒"
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} 分 ${pad(seconds % 60)} 秒`
  return `${Math.floor(minutes / 60)} 小時 ${pad(minutes % 60)} 分`
}

const AMOUNT = new Intl.NumberFormat("zh-TW")

/** A count with its thousands grouped: "1,284" */
export const amount = (n: number) => AMOUNT.format(n)

/**
 * `part` as a whole percentage of `whole`: "48%". A share that rounds to 0 or 100 but is neither reads "<1%" or
 * ">99%", so a few visits never look like none or all of them
 */
export function share(part: number, whole: number): string {
  if (part <= 0 || whole <= 0) return "0%"
  if (part >= whole) return "100%"
  const percent = Math.round((part / whole) * 100)
  if (percent < 1) return "<1%"
  if (percent > 99) return ">99%"
  return `${percent}%`
}

/** The beacon's event types (features/tracking/beacon.ts) */
const EVENTS = new Map([
  ["open", "開啟"],
  ["view", "瀏覽"],
  ["leave", "離開"],
  ["download", "下載 CV"],
  ["present", "報告模式"],
])
export const eventLabel = (type: string) => EVENTS.get(type) ?? type

/** The API's network kinds (api/src/meiou/kernel/network.py) */
const NETWORKS = new Map([
  ["company", "公司網路"],
  ["consumer", "一般網路"],
  ["unknown", "不明網路"],
])
export const networkLabel = (network: string) =>
  NETWORKS.get(network) ?? network

const STATUSES = new Map([
  [400, "送出的內容不符合格式"],
  [401, "Access 的登入已失效，請重新登入"],
  [403, "這個帳號沒有後台的權限"],
  [404, "找不到這筆資料"],
  [
    502,
    "GitHub 沒接下這次請求：token 可能過期或權限不夠；重按前先到 Actions 確認",
  ],
  [503, "後台暫時不能用：設定不完整，或 D1 寫不進去"],
])

/** What a panel says about the latest run of its workflow, and the words of its link to the run */
export interface RunNote {
  readonly text: string
  readonly link: string
}

/** The same for the sync workflow, which takes the pictures: the weekly runs are among its latest */
export function picturesNote(
  state: Run["state"],
  watched: boolean
): RunNote | null {
  switch (state) {
    case "running":
      return { text: "同步與拍圖進行中，完成後會自動部署", link: "看進度" }
    case "failed":
      return { text: "上次同步與拍圖沒有成功", link: "看紀錄" }
    case "succeeded":
      return watched
        ? {
            text: "拍圖完成，部署好（約幾分鐘）後重新整理就看得到；拍不成的列在紀錄裡",
            link: "看紀錄",
          }
        : null
  }
}

/**
 * What the panel says about the latest publish, and the words of its link to the run; null when there is nothing to
 * say. A success is only worth saying when the panel watched it happen
 */
export function publishNote(
  state: Run["state"],
  watched: boolean
): RunNote | null {
  switch (state) {
    case "running":
      return { text: "發布進行中，成功後草稿會清掉", link: "看進度" }
    case "failed":
      return { text: "上次發布沒有成功", link: "看紀錄" }
    case "succeeded":
      return watched
        ? { text: "發布完成，重新整理就是新內容", link: "看紀錄" }
        : null
  }
}

/**
 * The rules a draft's text must keep (src/i18n/text.ts), the two things meiou-admin checks besides, and why it starts
 * no publish
 */
const REFUSALS: Readonly<Record<Flaw | "locale" | "key" | "nothing", string>> =
  {
    nothing: "沒有草稿可以發布，可能已經發布完了",
    locale: "這個語言還沒上線，不能改",
    key: "網站上沒有這個鍵，可能已經被移除",
    empty: "文字不能是空的",
    length: `不能超過 ${amount(TEXT_LENGTH)} 字`,
    spaces: "開頭和結尾不能有空白",
    control: "有看不見的控制字元或 bidi 字元",
    period: "不能用全形句號（U+3002）",
    newline: "原文只有一行，草稿不能換行",
    placeholders: "大括號裡的 placeholder 要跟原文完全一樣",
  }

/** Why a draft cannot be saved or published: what flawOf found, or the reason meiou-admin gave */
export const refusalText = (code: string) =>
  Object.hasOwn(REFUSALS, code)
    ? REFUSALS[code as keyof typeof REFUSALS]
    : `meiou-admin 不收這個草稿（${code}）`

/** What went wrong, said so Alan knows what to do next */
export function explain(failure: Failure): string {
  switch (failure.kind) {
    case "network":
      return "連不到 meiou-admin：可能離線，或 Access 擋下了這次請求（還沒登入、登入過期，或瀏覽器沒有送出 Access 的 cookie）"
    case "shape":
      return "meiou-admin 回的資料格式不對：網站和 Worker 的版本可能不一致"
    case "refused":
      return refusalText(failure.refusal)
    case "status":
      return (
        STATUSES.get(failure.status) ?? `meiou-admin 回應 ${failure.status}`
      )
  }
}

/** Whether signing in again could fix it */
export const needsSignIn = (failure: Failure) =>
  failure.kind === "network" ||
  (failure.kind === "status" && failure.status === 401)
