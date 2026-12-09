import { type ReactNode, useCallback, useState } from "react"

import { RETENTION_DAYS } from "@/features/privacy/notice"

import { type Dashboard, dashboard } from "./api"
import { amount, duration, networkLabel, share } from "./format"
import { Outcome, PeriodField } from "./parts"
import { useCall } from "./use-call"

/** How far back the dashboard looks, in days; the last is as long as a visit's details are kept */
const PERIODS = [7, 30, 90, RETENTION_DAYS] as const

const NETWORKS = ["company", "consumer", "unknown"] as const

/**
 * The dashboard (docs/cv-site-design.md §14): the period's visits and messages as figures, then what the visits
 * reached, the networks and languages they came from, and the case studies they opened
 */
export function DashboardPanel() {
  const [days, setDays] = useState<number>(PERIODS[1])
  const load = useCallback(() => dashboard(days), [days])
  const [result] = useCall(load)

  return (
    <>
      <PeriodField periods={PERIODS} days={days} onChange={setDays} />
      <Outcome result={result}>
        {(figures) => <Figures figures={figures} />}
      </Outcome>
    </>
  )
}

function Figures({ figures }: { figures: Dashboard }) {
  const { visits, reach, networks } = figures
  return (
    <>
      <dl className="admin-tiles">
        <Tile label="造訪" value={visits} />
        <Tile label="經追蹤連結" value={figures.linked} />
        <Tile label="CV 下載次數" value={figures.downloads} />
        <Tile label="聯絡訊息" value={figures.messages} />
      </dl>
      {visits === 0 ? (
        <p className="admin-quiet">這段期間沒有造訪</p>
      ) : (
        <>
          <Section title="到達率" note="各自佔全部造訪的比例，不是依序的漏斗">
            <Meters
              whole={visits}
              rows={[
                { name: "打開作品", count: reach.works },
                { name: "看案例頁", count: reach.cases },
                { name: "下載 CV", count: reach.cv },
              ]}
            />
          </Section>
          <Section title="網路">
            <Meters
              whole={visits}
              rows={NETWORKS.map((network) => ({
                name: networkLabel(network),
                count: networks[network],
              }))}
            />
            <h4 className="admin-meta">已識別的公司</h4>
            {figures.companies.length === 0 ? (
              <p className="admin-quiet">這段期間沒有來自公司網路的造訪</p>
            ) : (
              <ol className="admin-ranks">
                {figures.companies.map(({ organization, visits: count }) => (
                  <li key={organization}>
                    <span>{organization}</span>
                    <span className="admin-figure">{amount(count)}</span>
                  </li>
                ))}
              </ol>
            )}
          </Section>
          <Section title="瀏覽器語言">
            <Meters
              whole={visits}
              rows={figures.languages.map(({ locale, visits: count }) => ({
                name: locale ?? "未提供",
                count,
              }))}
            />
          </Section>
          <Section title="案例">
            {figures.cases.length === 0 ? (
              <p className="admin-quiet">這段期間沒有人打開案例頁或報告模式</p>
            ) : (
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">案例</th>
                    <th scope="col">瀏覽</th>
                    <th scope="col">停留中位數</th>
                    <th scope="col">報告模式</th>
                  </tr>
                </thead>
                <tbody>
                  {figures.cases.map((row) => (
                    <tr key={row.slug}>
                      <th scope="row">{row.slug}</th>
                      <td>{amount(row.views)}</td>
                      <td>
                        {row.median_ms === null
                          ? "無"
                          : duration(row.median_ms)}
                      </td>
                      <td>{amount(row.presents)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Section>
        </>
      )}
    </>
  )
}

/** One headline figure */
function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="admin-tile">
      <dt>{label}</dt>
      <dd>{amount(value)}</dd>
    </div>
  )
}

function Section({
  title,
  note,
  children,
}: {
  title: string
  note?: string
  children: ReactNode
}) {
  return (
    <section className="admin-section">
      <h3 className="admin-title">{title}</h3>
      {note && <p className="admin-meta">{note}</p>}
      {children}
    </section>
  )
}

/**
 * A meter list: each row's name, a bar for its share of `whole`, and the count and share as text, so the bar only
 * repeats what the text says and can stay out of the accessibility tree
 */
function Meters({
  rows,
  whole,
}: {
  rows: readonly { readonly name: string; readonly count: number }[]
  whole: number
}) {
  return (
    <ul className="admin-meters">
      {rows.map(({ name, count }) => (
        <li key={name} className="admin-meter">
          <span className="admin-meter-name">{name}</span>
          <span aria-hidden className="admin-meter-track">
            <span
              className="admin-meter-fill"
              style={{ width: `${whole > 0 ? (count / whole) * 100 : 0}%` }}
            />
          </span>
          <span className="admin-figure">
            {amount(count)} · {share(count, whole)}
          </span>
        </li>
      ))}
    </ul>
  )
}
