# meiou 作為 CV 網站的設計決定

2026-11-30 與 Alan Su 逐題確認的結果；這份文件記錄已定的決定與理由；實作時以這裡為準，改變決定時先改這份文件

## 1 目標與讀者

- 主攻 Product / Fullstack Software Engineer，地區：台灣、海外遠端、日本
- 公開名字 Alan Su；網址維持 `susx-meiou.susx.workers.dev`（自有網域要年費，違反零花費原則）
- 語言：見第 11 節，9 種語言，`en-US` 為預設
- 讀者順序：招募人員（6–30 秒）→ Hiring Manager → 面試官

## 2 資訊架構：三層漸進式披露（Progressive Disclosure）

| 層       | 給誰      | 內容                                                                  |
| -------- | --------- | --------------------------------------------------------------------- |
| 1 首屏   | 招募人員  | 一句話定位、職稱、年資、核心技能、Download CV、Contact，10 秒內讀完   |
| 2 作品卡 | 兩者      | 問題 → 技術 → 結果，附宣傳片；每張卡有 `Summary / Technical` 局部切換 |
| 3 案例頁 | Tech Lead | 架構圖、技術取捨、難題、指標、repo 連結                               |

不做整頁的讀者切換：讀者不必先選身分，每層都能單獨分享連結

## 3 報告模式（Present Mode）

- 每個案例頁有 `Present`；`/present` 是總覽流程：自我介紹 → 經歷摘要 → 深入一個案例
- 借用 open-slide 的設計，不引入套件：1920×1080 固定畫布等比縮放、頁面陣列加上順序對應的 `notes`、`?p=N` 記錄頁碼
- 鍵盤：方向鍵／空白／PgUp／PgDn 翻頁，Home／End，數字鍵跳章，`Esc` 離開，`f` 進入報告，`p` 開講者視窗
- 講者視窗：目前頁、下一頁、備註、計時器；兩個視窗用 `BroadcastChannel` 同步
- 投影片由案例資料的章節產生，網頁與報告只有一份內容
- 不用 open-slide 的理由：它是獨立 app、文件沒有說明如何嵌入，而且一頁投影片是任意程式碼，跟「內容由資料產生」相反
- 2026-12-04 實作（第 4 段 PR 5，`src/features/present/`）：
  - 案例頁的 `Present` 打開同一個網址上的覆蓋層（原生 `<dialog>` 加 `?p=N`），不另開網址：每多一個案例只多一種語言數的頁面與 CSP 規則（上限 100 條）；投影片在 hydrate 之後才掛上，預先渲染的 HTML 沒有查詢字串
  - 投影片文字直接用案例的 body，一段一張；寬字元（中日文）算兩個拉丁字母寬，短於 240 的段落放大成一句話；架構圖與每個決定各一張；數字鍵依頁面上的章節編號跳轉
  - `/present` 總覽（每種語言一頁）：封面、經歷、學歷與工作授權、技能、案例列表；字句全部取自首頁已有的訊息，案例卡片連到該案例的 `?p=1`
  - 1920×1080 畫布用容器查詢單位縮放（`--u: calc(100cqw / 1920)`），不需要 JavaScript 量尺寸，也不用 `style` 屬性（CSP）
  - 頁碼以元件狀態為準、網址隨後同步：網址更新是非同步的，連按兩鍵時第二鍵要從第一鍵的結果算起；只改查詢字串時不重新載入 loader（`shouldRevalidate`）
- 2026-12-04 講者視窗（第 4 段 PR 6）：
  - `P` 或控制列的按鈕用 `window.open` 開同一個網址加 `view=speaker`，不另開網址，也不多 CSP 規則；畫面是目前這張、下一張、備註、計時器（可暫停、歸零）
  - 同一頁的所有視窗共用以網址路徑命名的 `BroadcastChannel`，任一邊翻頁另一邊跟著翻；收到的頁碼只顯示、不再轉發
  - 備註是章節的 `notes`，同一章的每張投影片都顯示；封面與 `/present` 總覽沒有備註，畫面寫明「這張沒有備註」，不另寫講稿
  - 講者視窗按 `Esc`：由 `P` 打開的就關掉視窗；直接用網址打開的就離開投影片

## 4 匯出

- 2026-12-05 決定（使用者選擇）：CV 在 build 時印成 PDF；投影片不預印 40 份（4 案例 × 8 語言加 8 份總覽，PDF 帶建立時間，每次部署都會重傳），改成列印版面：每份投影片在 `<body>` 下多一份隱藏的全部投影片，列印時只印它，一張一頁 1920×1080，瀏覽器「另存 PDF」就是向量文字的投影片；控制列加列印按鈕；Chrome 把可變字型（Geist、Noto Sans TC）存成 Type 3，所以 PDF 偏大：英文總覽 5 頁約 7 MB、中文 Fovea 20 頁約 25 MB
- **PDF**：Playwright 開 `/present?print`，`@page { size: 1920px 1080px }`，`page.pdf()` 輸出向量文字；影片換成海報畫面加網址
- **PPTX**：混合做法：背景是去掉文字的投影片截圖，上面疊原生文字框，座標取自 `boundingBox()`；備註寫進講者備註；用 pptxgenjs
  - pptxgenjs 不能嵌入字型，所以投影片字型要選有合理替代字型的
  - 投影片的文字一律來自資料欄位，不寫死在 JSX
- **CV PDF**：跟網站讀同一份資料；另有日式履歷書模板
  - 2026-12-05 實作：`/cv/`（每種語言一頁）是可列印的 CV，只放 L1 公開欄位：定位、年資與地點、網站與 GitHub、經歷、技能、精選作品（四個案例與其 lede）、學歷、軍中背景、工作授權；CI 在 `pnpm check` 之後裝 Chromium，`scripts/cv-pdf.ts` 從本機埠提供 `build/client`、印成 A4 寫進 `build/client/cv/Alan-Su-CV-<語言>.pdf`，跟網站一起部署；首屏加 Download CV（下載時送 `download` 事件，`target` 是語言）
  - 全站的紙紋（`body::after` 的 SVG 雜訊）列印時會變成鋪滿每頁的點陣圖：兩頁 CV 4.2 MB、投影片 7–25 MB；列印時拿掉之後 CV 是 87 KB（zh-TW 512 KB）；CV 印成白底，不印頁面的米色背景
  - 日式履歷書要 L3 資料（照片、出生日期、地址），不在 repo 裡，仍未做

## 5 個人資料分級

| 等級    | 出現在                   | 欄位                                                                               |
| ------- | ------------------------ | ---------------------------------------------------------------------------------- |
| L1 公開 | 網站、公開版 PDF 與 PPTX | 姓名、職稱、技能、經歷（匿名化）、學歷、城市、LinkedIn、GitHub、工作授權、聯絡表單 |
| L2 投遞 | 後台匯出的投遞版 PDF     | email、電話                                                                        |
| L3 日式 | 日式履歷書 PDF           | 照片、出生日期、地址                                                               |

- L2、L3 存在 D1 的獨立資料表，發布流程不讀這張表；只能從後台匯出並直接下載
- 網站不放照片
- 雇主名稱不公開；學校可以公開
- 經歷用 XYZ 公式（Accomplished X as measured by Y, by doing Z），專案寫功能描述，不寫內部名稱

## 6 前端

- React Router 框架模式，build 時預先渲染（Prerender）每個網址：案例頁、中英兩種語言、`/present`
- 改用真正的網址（`/work/<id>`），取代 `#` 錨點；每頁有自己的 title、description 與 `og:image`
- 不用 Next.js：網站是靜態發布，SSR、ISR、Server Actions 都用不到；Server Actions 會跟 FastAPI 重疊；SSR 在 Workers 免費方案吃 10 ms CPU 預算
- 2026-12-02 查證並實作（React Router 8.5.3）：`react-router.config.ts` 設 `ssr: false` 加 `prerender` 路徑清單，輸出到 `build/client`；第 3 段第 2 個 PR 先預先渲染 `/`，案例頁與語言路徑在各自的 PR 加進清單
- 框架模式用內聯 script 接手頁面，跟 CSP 的 `script-src 'self'` 衝突；採 hash 型 strict CSP（web.dev 對靜態頁面的建議）：build 後算出每段內聯 script 的 sha256 寫進 `_headers`，其他內聯 script 照樣被擋；Next.js 的靜態輸出也有同樣問題，而且它的 nonce 做法需要每次請求動態產生頁面
- `_headers` 每行上限 2,000 字元，全部 hash 併在一條 CSP 時，第二個案例就會超過；2026-12-04 起（第 4 段 PR 2）每個預先渲染的頁面一條規則：先 `! Content-Security-Policy` 移除 `/*` 的那條（Cloudflare 對同名標頭會用逗號合併，兩條 CSP 會同時生效），再寫只允許該頁 hash 的 CSP；`/*` 留給任何網址都可能出現的 HTML（404 頁、SPA fallback）；Cloudflare 上限 100 條規則，超過時 build 失敗；本機 `wrangler dev` 驗證每頁只有一條 CSP；上線後發現根路徑 `/` 例外：Cloudflare 在 `/` 上沒有移除 `/*` 的 CSP（`wrangler dev` 沒有這個差異），首頁同時帶兩條、內聯 script 被擋、無法 hydrate；修法是 `/*` 的 CSP 也放首頁的 hash，並讓部署後的 smoke test 檢查回應上的每一條 CSP 都放行頁面的每段內聯 script，失敗就自動回滾
- 預先渲染會把 `style` prop 寫成 HTML 屬性，被 `style-src 'self'` 擋下；動態樣式從 JS 用 CSSOM 設定

## 7 後端

- uv、FastAPI on Cloudflare Python Workers（`from workers import asgi`）、Vertical Slice 程式碼結構
- 功能：
  - **聯絡表單**：寫進 D1、Discord 通知、Turnstile 防濫用
    - 2026-12-03 實作（第 3 段 PR 6，`api/src/meiou/features/contact/`）：`POST /api/contact` 收 text/plain 的 JSON（CORS 簡單請求，不需要 preflight），回應帶 `Access-Control-Allow-Origin` 只給 `SITE_ORIGIN`；先用 Siteverify 兌換 Turnstile token（不送訪客 IP），檢查 hostname 與 action `contact`，通過才寫進 D1 `messages`；Turnstile 連不上回 503，token 不被接受回 403，缺 `TURNSTILE_SECRET` 或 `SITE_ORIGIN` 時表單整個關閉（503）
    - 通知信仍等第 5 段決定管道；在那之前用 `api/tools/messages.py` 從終端機看新訊息（使用者選擇，2026-12-03）
    - 2026-12-09 決定（使用者選擇）：通知走 Discord webhook，只送摘要（「新的聯絡訊息 #12 · ja」），姓名、Email、公司與內文留在 D1；見第 14 節
    - 欄位：姓名、Email、公司（選填）、訊息；Email 只檢查格式
    - 這個路由不在部署前的 priming 裡：它要等真的 fetch 到 Turnstile，priming 沒有 event loop 推不動
  - **追蹤連結** `/r/<slug>`：記錄開啟、看了哪些案例、是否下載 PDF；用 `request.cf.asOrganization` 識別公司網路，只存組織名稱，不存 IP；儀表板分「已識別的公司」與「一般網路」
  - **內容管理**：D1 只存顯示文字與連結；顏色、字型、排版留在程式，走第 13 節的設計 token
- 未確認：Python Workers 是 GA 還是 beta、Python 存取 D1 的寫法（FFI）、Pyodide 在 10 ms CPU 內的表現

### 內容發布流程（Publish Pipeline）

```
後台編輯 → D1 草稿 → Publish
  → GitHub Actions：D1 匯出 JSON 快照 → Pydantic 與 TS schema 驗證（不過就停）
  → 預先渲染全站 → 產生 PDF 與 PPTX → 部署 → 快照 commit 回 repo
```

網站執行時不讀 D1；有草稿與已發布之分；每次發布都有 git 紀錄可以回滾

2026-12-09 決定（使用者選擇），取代上面的流程：

```
正式網站上的編輯模式 → D1 草稿 → 發布
  → GitHub Actions：讀 D1 草稿 → 寫回 src/i18n/messages/*.json
  → en-US 改過的鍵由 Claude Code（claude-code-action）翻譯其他語言 → pnpm i18n 記下原文 hash
  → pnpm check → commit 到 main → 觸發 CI/CD（印 CV、部署、smoke test、失敗回滾）
  → 刪掉已發布的草稿 → Discord 通知成功或失敗
```

- git 仍是已發布內容的唯一來源，D1 只放還沒發布的草稿；每筆草稿記下編輯時原文的 hash，發布時原文已經被 PR 改過就停下，不覆蓋
- 翻譯用官方 `anthropics/claude-code-action`，token 由 `claude setup-token` 產生、存成 repo secret `CLAUDE_CODE_OAUTH_TOKEN`，用 Pro 方案的額度，不另外花錢；額度用完時發布失敗、草稿留著，晚點重試
- 不做「存了就上線」：那要訪客每次從 D1 讀文字，舊字會先閃一下、搜尋引擎只看到舊字、每次造訪多一個請求；發布到上線約 5 分鐘
- 可以編輯的是經過 `t()` 的文字；專案清單（每週同步）、案例架構圖的專有名詞和網站名稱留在程式
- PPTX 不做：2026-12-05 決定投影片改用列印版面；CV PDF 照第 4 節在 build 時印
- 2026-12-10 實作（第 5 段 PR 5a，使用者選方案 A：後台按鈕觸發，拆成 5a workflow 與 5b 按鈕）：`.github/workflows/publish.yml` 手動啟動，`dry_run` 只翻譯與檢查；一次只跑一個；判斷寫在 `scripts/publish-plan.ts`（純函式，有測試），`scripts/publish.ts` 只搬資料
  - Prepare job（唯讀權限）：用 D1 HTTP API 帶參數讀草稿；任何一筆的原文在草稿開始後改過（stale），或不符合文字規則，整次停下；跟現在文字一字不差的草稿（上次 commit 後沒刪到）清掉，鍵或語言已經不在網站上的草稿刪掉並列在通知裡；en-US 改過的鍵，其他 8 種語言（含沒上線的 `ja`）交給翻譯，同一次也改了的語言用草稿的字、標 `reviewed`；`pnpm check` 加印 CV 通過才往下
  - 翻譯用 `anthropics/claude-code-action/base-action`（固定在 commit SHA）：prompt 走檔案，文字不會以步驟輸入的形式印在 log；在空目錄執行，讀不到 repo 的設定；Claude 只有回答用的 `StructuredOutput` 一個工具（`--tools=`，action 解析參數時會丟掉空字串，不能寫 `--tools ""`），腳本再檢查執行紀錄裡的工具清單；回答必須剛好是要求的語言與鍵，每筆過 `flawOf`，U+3002 由腳本刪掉或換成「；」，標 `machine`
  - 2026-12-10 資安審查：Claude Code 會在 client 端把 prompt 裡的 `@路徑` 展開成檔案內容，連 JSON 字串裡的也算，關掉工具擋不住（本機對 mock API 重現）；所以 prompt 裡不放 `@`（寫成 JSON 逸出 `\u0040`），翻譯步驟另設 `CLAUDE_CODE_DISABLE_ATTACHMENTS=1`；回答裡沒被要求的項目只印數量，不印模型給的字串
  - Commit and deploy job（寫入權限，不跑 `pnpm install`，依賴套件碰不到寫入 token）：push 到 main（檢查期間 main 動過就失敗，重跑一次）、觸發 CI/CD、刪掉已發布的草稿（只刪讀到的那一版；發布中又存的保留，`base` 改成剛發布的文字）、等部署結果
  - Notify job：Discord 通知完成、停下、失敗，或已提交但沒確認部署；repo 公開，所有 log 只印語言和鍵
  - 限制：一次改很多段長文字時，8 種語言的翻譯可能超過模型單次回答的長度（沒實測），那次發布會失敗、草稿留著；meiou-admin 的原文要等部署完才更新，部署中對剛發布的鍵再存的草稿會標成 stale
- 2026-12-10 實作（第 5 段 PR 5b）：圖示列的「草稿（n）」改成「發布（n）」，同一個面板：上面是按兩次才送出的發布按鈕，下面的草稿對照就是送出前的確認（沒有審稿這步）；有會讓發布停下的草稿時按鈕停用
  - meiou-admin 加 `POST /api/publish`，沿用其他寫入路由的 Access、`Origin`、`x-meiou-admin` 檢查：沒有草稿回 400 `{refusal: "nothing"}`；用 GitHub REST API（版本 2026-03-10，直接回傳 run 的網址）在 main 觸發 `publish.yml`，回 202 與連結；GitHub 拒絕回 502
  - token 是只限這個 repo、Actions 讀寫的 fine-grained token，存成 Worker secret `PUBLISH_GITHUB_TOKEN`；沒設或過期只有發布不能用，其他後台功能照常，Actions 頁面仍可手動跑
- 2026-12-10 實作（發布狀態，第一次線上發布後使用者回報：草稿還在、按鈕又能按）：meiou-admin 加 `GET /api/publish`，回 publish.yml 在 main 最新一次 run 的網址與狀態（running／succeeded／failed）；面板打開時讀一次，進行中每 15 秒再問，期間發布按鈕停用，結束時重讀草稿
  - 狀態來自 GitHub 而不是瀏覽器記憶，所以重新整理、換裝置、從 Actions 頁面啟動的都看得到（含 dry_run）；讀不到狀態時按鈕照常可按，重複觸發由 workflow 的 concurrency 擋住

### 儲存分工

- **D1（關聯式，SQLite）存事實**：內容、追蹤事件、聯絡訊息、L2 與 L3 個資
- **KV 存讀多寫少、可以過期的查詢**：後台 session（TTL 8 小時）、追蹤連結查詢表（發布時從 D1 同步）
  - 2026-12-09：後台的登入由 Cloudflare Access 的 session 管，不放 KV
- KV 只是 D1 的投影，壞掉可以從 D1 重建；不用 KV 計數（同一個 key 每秒只能寫一次）
- 目前不用 Durable Objects

### 後台

- 獨立的 Worker `meiou-admin`，跟公開的 Worker 共用 D1 與 KV；公開的 Worker 裡沒有後台程式碼
- 兩層驗證都要過：
  1. Cloudflare Access（邊緣）；Worker 驗證 `Cf-Access-Jwt-Assertion`（RS256，依 `kid` 從 JWKS 取公鑰，檢查 `iss`、`aud`、`exp`）
  2. GitHub OAuth，只放行 GitHub 數字 user id；cookie `HttpOnly`、`Secure`、`SameSite=Strict`，修改類請求檢查 CSRF
- 拆成獨立 Worker 的理由：Access 在 `workers.dev` 上保護整個 Worker，不能只保護一個路徑
- 2026-12-09 決定（使用者選擇），取代上面兩層驗證的設計：
  - 後台做在正式網站上：網址加 `?admin` 是開關，打開才載入後台模組（獨立的 chunk），訪客不會下載或執行後台程式，也不會多送請求
  - 後台模組先問 `meiou-admin` 的 `/api/session`：沒登入只顯示登入按鈕，整頁跳到 `meiou-admin.susx.workers.dev/login` 走 Access 登入，驗證後跳回原頁（只接受正式網站的網址，防開放式重新導向 Open Redirect）；確認登入後在這個分頁的 sessionStorage 記一個標記，換頁、換語言、重新整理都還在，關掉分頁就消失；訪客不會有這個標記，隱私權聲明加一句說明，`notice.test.ts` 放行這一項
  - 登入後出現圖示列：編輯模式開關、儀表板、追蹤連結、聯絡訊息、發布（顯示待發布數量）、登出；面板用 `<dialog>`；介面文字用繁體中文，不走網站的 i18n
  - 編輯模式：點頁面上的文字開編輯框，打字時頁面即時預覽，儲存寫進 D1 草稿；在翻譯頁上改的是那個語言，狀態改成 `reviewed`
  - API：獨立的 Worker `meiou-admin`（TypeScript，只有 API），跟 meiou-api 共用 D1；公開的 meiou-api 不加後台程式
  - 驗證：Cloudflare Access 在邊緣用 GitHub 登入，只放行 Alan 的 email，session 8 小時；Worker 再驗 `Cf-Access-Jwt-Assertion`（RS256 簽章、`aud`、`iss`、`exp`、`nbf`，email 必須是 Alan 的），設定缺漏時一律拒絕；不自己寫 OAuth、session 和 CSRF token
  - 取捨：正式網站上只要跑了惡意 script（XSS、被汙染的套件），在 Alan 登入期間就能用他的身分呼叫後台 API，放在獨立網址就沒有這個風險；使用者選擇在真正的頁面上編輯，殘餘風險用下面的措施壓低
- 資安措施：
  1. API 只開窄的操作：存草稿（只限既有的鍵、純文字、placeholder 與原文一致、有長度上限）、建立追蹤連結、讀儀表板、觸發發布；不能下任意 SQL、不能刪資料，拿不到任何 secret
  2. 草稿不直接上線：發布要通過 CI 全部檢查，每次發布都發 Discord 通知、留 git 紀錄，可以 `git revert`
  3. 每次登入發 Discord 通知，帳號被盜用時馬上知道
  4. 正式網站維持 hash 型嚴格 CSP，文字一律當純文字輸出，不用 `innerHTML`；`connect-src` 加上 `meiou-admin` 的網址
  5. CORS 只允許正式網站（帶 credentials），每個請求要帶自訂標頭並檢查 `Origin`，只收 JSON：`workers.dev` 在 Public Suffix List 上，Alan 名下的 Worker 都算同一個 site，不能只靠 SameSite
  6. Access 把 preflight 交給 Worker（Bypass OPTIONS requests to origin），Worker 對 preflight 只回 CORS 標頭；2026-12-09 設定時發現 Worker 目的地的 application 在後台沒有 CORS 與 cookie 設定，preflight 會停在 Access，改用 Access API 開 `options_preflight_bypass`（PUT 整個 application），實測 preflight 由 Worker 回 204、未登入的 GET 仍是 Access 的 302、其他 origin 的 preflight 由 Worker 回 403
  7. API 回應 `Cache-Control: no-store`，每次寫入記稽核紀錄；後台 Worker 關掉 preview URL
  8. 每個 PR 合併前跑 security review
- 儀表板照第 14 節做，不把聯絡訊息跟造訪連在一起（訊息本身有公司欄位）；L2、L3 個資和私人 PDF 之後再做（2026-12-09 使用者選擇）
- PR 順序：1 Discord 通知；2 後台 Worker、Access 驗證、登入；3 開關、圖示列、儀表板、追蹤連結、聯絡訊息（取代 `api/tools/links.py` 與 `messages.py`）；4 編輯模式與 D1 草稿；5 發布流程
- 2026-12-09 實作（第 5 段 PR 2，`admin/`）：`GET /login?next=` 驗過 token 就發 Discord 登入通知，303 回到 `next`（只收正式網站的網址，其他一律回首頁加 `?admin`）；`GET /api/session` 回 `{"admin": true}`；`/api/` 只回應正式網站的 `Origin`、要帶 `x-meiou-admin: 1`，preflight 只放行 GET 與這個標頭；token 無效回 401，email 不是 Alan 的回 403，設定缺任何一項全部回 503；驗 token 用 jose（Cloudflare 文件的 Workers 範例也用它），只收 RS256，`exp`、`nbf`、`email` 必須存在；Access 的 cookie 設 SameSite Lax、HttpOnly（Strict 會讓 Access 的登入重新導向打轉）；入口模組只匯出 handler，因為 workerd 把每個 export 都當成 entrypoint；CI 另開 Deploy admin job，失敗不會觸發網站的回滾；security review 指出登入通知只在 `/login` 發，有效的 Access session 直接打其他路徑不會觸發，現在 API 只有 `/api/session`、沒有資料可拿，所以 PR 3 加 D1 綁定時，要在任何讀寫資料的路由上線前改成每個 token 第一次被用到就發（D1 記一筆，用 `RETURNING` 判斷是不是第一次，順便當登入稽核紀錄）
- 2026-12-09 實作（第 5 段 PR 3a）：登入通知改成每個 Access token 第一次被用到就發，不論路徑：`logins` 表（migration 0004）存 token 的 SHA-256、時間、網路與國家，`INSERT … ON CONFLICT DO NOTHING RETURNING` 有回傳才發通知；D1 寫不進去時 Access 之後的一切都回 503（fail closed）；新增 `GET /api/links`、`POST /api/links`（JSON `{label}`，1 到 100 字，代碼用拒絕取樣避免偏差，撞號重抽三次）、`GET /api/links/<code>`（造訪依時間排序，各帶事件）、`GET /api/messages?days=`（1 到 365，預設 30）；preflight 依路徑回允許的方法，標頭放行 `x-meiou-admin` 與 `Content-Type`；測試用 node:sqlite 套真的 migration，跟 api/tests/fakes.py 同一個做法；儀表板的整體統計與前台留給 3b
- 2026-12-09 實作（第 5 段 PR 3b，`src/features/admin/`，使用者選方案 A：儀表板拆到 3c）：`Root` 在 hydration 後看網址的 `?admin` 或這個分頁的標記，有才用 `React.lazy` 載入後台 chunk，預先渲染的 HTML 不變；後台先問 `/api/session`（帶 credentials 與 `x-meiou-admin`，`redirect: "error"`：Access 對沒登入的請求回 302 而且沒有 CORS 標頭，前台只會拿到網路錯誤，當成沒登入）；確認後在 sessionStorage 記標記並拿掉網址的 `?admin`，免得複製出去的網址帶著它；登入鈕走 `/login?next=<目前頁面的路徑加 ?admin=back>`（`/login` 只收網站上的路徑，完整網址會被送回首頁），登入回來還確認不了就把原因寫出來，不會讓人一直按登入；圖示列在右下角（追蹤連結、聯絡訊息、登出），面板是原生 `<dialog>`，API 回應先檢查形狀再用，文字一律當純文字輸出；有標記或 `?admin` 的分頁不送 beacon，Alan 自己看網站不算進統計；登出先清標記，再到 meiou-admin 的 `/cdn-cgi/access/logout` 結束 Access session；`connect-src` 加 meiou-admin；`api/tools/links.py` 與 `messages.py` 刪除（要用可從 git 歷史拿回）；admin API 只認正式網站的 Origin，本機只能看到登入鈕，已登入的畫面在本機用瀏覽器暫時替換 `fetch` 驗證；cookie 與 CORS 在 2026-12-09 上線後驗證過（登入來回、跨站帶 cookie 的請求、days 驗證、後台分頁不送 beacon、Access 登出）
- 2026-12-09 實作（第 5 段 PR 3c，使用者選方案 A）：meiou-admin 加 `GET /api/dashboard?days=`（1 到 180、預設 30，180 天是造訪細節的保存期限，之後只剩 `monthly_totals`），Worker 用唯讀 SQL 從 visits 與 events 算，一次回傳：總覽（造訪、其中經追蹤連結、CV 下載次數、同期間的聯絡訊息數）、到達率、網路、瀏覽器語言、案例；第 14 節的漏斗做成到達率：打開作品（`view` 且 target 不是 `case/` 開頭）、看案例頁（`view` 且是 `case/` 開頭）、下載 CV，各自佔全部造訪的比例，不是依序的漏斗，因為可以從首屏直接下載 CV、從連結直接進案例頁；聯絡訊息不跟造訪相連，只算總數；案例列出每個 slug 的瀏覽次數、停留時間中位數（分頁開著不關會把平均拉得很長，所以用中位數，用 window function 在 SQL 裡算）、報告模式次數（`overview` 是總覽簡報）；網路分公司、一般、不明三類，另列已識別的公司與造訪次數；前台圖示列把「儀表板」放第一個，期間 7、30、90、180 天，數字是統計卡，比例是 meter list（名稱、長條、數字與百分比），長條只用一個墨色（`--primary`，軌道是 `--foreground` 的 10%），不加圖表套件，寬度由 React 在 client 端設定（走 CSSOM，不受 CSP 限制）；不收新資料，隱私聲明不動；D1 免費額度：一次開啟約讀 440 列（2026-12-09 正式資料），每天 500 萬列的上限用不到
- 2026-12-09 決定（使用者選擇）：後台入口維持網址加 `?admin`，公開頁面不放看得到的登入圖示，Alan 用書籤開 `/?admin`
- 2026-12-10 實作（第 5 段 PR 4b，`src/features/admin/`）：圖示列加「編輯模式」開關（第一個）與「草稿（n）」（發布按鈕之後的位置）；`I18nProvider` 加覆寫層 `src/i18n/overrides.ts`：React 外的小 store，用 `useSyncExternalStore` 讀，預先渲染與 hydration 讀空的，訪客的分頁永遠是空的，所以頁面跟原本一樣；後台一出現就讀全部草稿，Alan 的分頁顯示草稿，打字時頁面即時換成打的字；`<title>` 與 meta 由 route 的 `meta` 從 loader 資料產生，不走 context，不會即時預覽
  - 點文字反查鍵：編輯模式在 window 的 capture 階段攔下頁面上的點擊（連結不開、按鈕不按，後台自己的介面照常），從被點的元素往上最多 4 層，拿 `aria-hidden` 以外的文字比對這一頁顯示中的訊息：placeholder 當萬用字元，有空行的訊息逐段比對，只有 placeholder 和符號的訊息不比對；對到一個鍵就開編輯框，多個就列出來選，對不到就提示改用搜尋（專案清單、專有名詞、網站名稱寫在程式裡）
  - 編輯框是 non-modal，在左下角，頁面還能點；可搜尋這一頁的鍵與文字，改的是這一頁的語言；儲存前去掉前後空白，前台先用 `flawOf` 檢查，存檔走 `PUT /api/drafts`，meiou-admin 拒絕時顯示原因；有還沒儲存的修改時，點別的文字不換鍵；編輯框開著時草稿在草稿面板放回原文，或打開面板重讀清單時被別的分頁改了，沒改過的文字跟著換，打過的字留著（2026-12-10 正式網站驗證時發現原本會留著放回前的草稿，看起來像沒存的修改）
  - 草稿面板列出所有語言的草稿，原文與草稿對照，標出 stale；「放回原文」要按兩次，送出原文就刪掉那筆草稿；網站上已經沒有的鍵放不回原文（API 只收網站有的鍵），留給發布流程處理
  - 本機用暫時替換 `fetch` 的假 API 驗證：點文字反查（一個鍵、多個鍵）、即時預覽、存草稿、前台規則、拒絕原因、放回原文、搜尋、關掉編輯模式後連結恢復；2026-12-10 部署後在正式網站驗證過：`PUT /api/drafts` 的 preflight 過 Access、存一筆草稿再放回原文（`draft_saves` 留下兩筆稽核紀錄）、訪客的頁面只有原文
- 2026-12-09 實作（第 5 段 PR 4a，使用者選方案 A：編輯模式點頁面文字反查鍵，另有可搜尋的清單；拆成 4a 後端、4b 前台）：migration 0005 加 `drafts`（每個鍵加語言一筆：文字、存檔時間，`base` 是草稿開始時原文 SHA-256 的前 8 碼）與 `draft_saves`（每次存檔的稽核紀錄：鍵、語言、文字、哪一次登入，`login` 參照 `logins.token`，放回原文時文字是 null）；meiou-admin 加 `GET /api/drafts`（全部草稿，最新存的在前，附上現在發布的原文與 `stale`：原文在草稿開始後被改過，發布會停下）與 `PUT /api/drafts`（`{key, locale, text}`，存好後回傳全部草稿；不合格回 400 與 `{refusal}`：`locale` 不是上線的語言、`key` 不是網站有的鍵，或 `src/i18n/text.ts` 的規則：只有空白、超過 4000 字、前後有空白、控制字元與 bidi 字元、U+3002、單行的文字換行、placeholder 跟原文不同）；草稿與稽核紀錄在同一個 D1 batch 寫入，要嘛都寫進去、要嘛都沒有；同一筆草稿再存時保留最初的 `base`；放回原文就刪掉那筆草稿，所以 API 的寫入仍然只有「存草稿」一種，沒有刪除的路由；`ja` 沒上線所以不能改；原文來自打包進 Worker 的 `src/i18n/messages/*.json`（整個 Worker gzip 後約 206 KiB，免費方案上限 3 MB），CI 每次推 main 都部署 admin，原文跟網站同步；`placeholders()` 從 scripts 搬到 `src/i18n/text.ts`，Worker、前台（4b）與翻譯測試共用同一套規則；測試逐一確認目前發布的文字都符合這些規則，原樣存回不會被擋

## 8 效能預算

| 指標           | 預算    | 來源           | 理由                                                                                                                               |
| -------------- | ------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 暖機 CPU p95   | < 25 ms | tail           | 實測約 11 ms，主要是 D1 與 KV 的讀取；超過免費方案 10 ms 上限的尾端在 2,000 多個請求裡沒有造成任何失敗，真的失敗時由錯誤率那條擋下 |
| 冷啟動 CPU p95 | < 50 ms | tail           | 防止改動讓冷啟動變重；實測約 30 ms                                                                                                 |
| 錯誤率         | < 0.1%  | bench 的回應碼 | CPU 超用的真正後果是請求失敗，這條是硬性閘門                                                                                       |
| 部署快照時間   | < 3 秒  | 部署輸出       | Python Workers 回報的 Startup Time 是建快照的時間，約 2 秒                                                                         |

- 2026-11-30 依第 1 段實測修訂兩次：原本是「啟動 < 1 秒、CPU p95 < 7 ms」，先改成暖機 < 10 ms，再因為 tail 漏收保持連線的事件、補齊樣本後實測約 11 ms 而改成 < 15 ms；冷啟動的成本來自 Pyodide 在新 isolate 上暖機，Python 程式這邊已壓不下去，而 wrangler 回報的啟動時間量的是部署時建快照，不是訪客等待的時間
- 2026-12-04 暖機 CPU p95 從 < 15 ms 放寬到 < 25 ms（使用者選擇）：12-03 到 12-04 同一份 Worker 程式碼在各次部署量到 11–17 ms（每次量兩輪），15 ms 為沒動 Worker 的部署開了 #23、#25、#27、#30 四個 issue；25 ms 高於目前每次量測（單一路由最高 23 ms），每個請求多花一半 CPU 的改動仍會超標
- 2026-12-02：同一份程式在 11/30 量到冷啟動 p95 11–29 ms、部署快照 2.2–2.7 秒，12/02 量到 59 ms 與 4.5 秒，重跑一次又變成暖機 19 ms 超標；是 Cloudflare 當天變慢，不是程式變重；固定的絕對預算會讓跟 Worker 無關的 PR 也被擋下，所以改成兩件事分開回答（當天曾暫時放寬到 75 ms 與 5 秒，已還原）：
  - **PR 有沒有讓它變慢**：PR 部署到 staging，同一次執行裡 staging 與正式環境在同一時間收到同樣的請求；PR 版的 CPU 中位數（p50）不超過「正式環境 × 1.4 + 3 ms」（冷啟動與暖機各自比；p95 只顯示），錯誤率 < 0.1% 就通過；部署快照在 PR 只顯示，超過 5 秒才擋；結果留言在 PR 上
  - **整體還在不在預算內**：上表的絕對預算由 main 部署後與每週對正式環境的量測負責，超標就開 GitHub Issue，不讓部署失敗（程式已經上線）；要連續兩次超標才算：CPU 超標時立刻再量一次，部署快照則要這次與 main 上一次部署都超過 3 秒
- 2026-12-03：PR 的比較從 p95 改成中位數；同一份程式的正式環境 p95 在不同次執行間從 7 到 62 ms（冷啟動）、10 到 16 ms（暖機），比兩個 p95 讓 5 個沒碰到受測路由的 PR 有 2 個被誤擋，重跑就過；每個請求都多花的 CPU 一樣會推高中位數
- 2026-12-03：main 的 3 次部署各開了一個超標 Issue（部署快照 7.1 秒與 4.9 秒、暖機 p95 16 ms），同一份程式在中間量到 2.0 秒與 11 ms；改成連續兩次超標才開 Issue，預算數字不變
- bench 也會打正式環境（PR 的對照組、main 部署後、每週），每次幾百個請求，遠低於免費方案每天 10 萬個；beacon 會寫進正式的 D1，bench 結束時（含中途失敗）刪掉自己建立的造訪與事件，不進入追蹤統計
- 真實流量的統計等有流量之後再接 Analytics

### 第 1 段實測（2026-11-30，免費方案，台北連線，由 SIN 節點回應）

| 版本                                          | 冷啟動 CPU p50 / p95 | 暖機 CPU p50 / p95                     |
| --------------------------------------------- | -------------------- | -------------------------------------- |
| SDK 預設 entrypoint、同步路由                 | 12 / 87 ms           | 11 / 32 ms                             |
| 改成 async 路由與 dependency                  | 20 / 129 ms          | 5 / 23 ms                              |
| 再加上 priming 與略過每個請求的 lifespan      | 7.5 / 31 ms          | 4 / 5 ms                               |
| 再加上 `gc.freeze()`（staging，部署後立刻量） | 5–10 / 23–46 ms      | 3–5 / 4–6 ms（樣本被 tail 漏收，偏低） |
| 同一版，請求間隔 0.5 秒、每列至少 20 筆       | **5–9 / 27 ms**      | **5–8 / 12 ms**                        |

- 第 2、3 列是同時段 50/50 漸進式部署的 A/B，其他列是不同時段量的；最後一列的量測先送 15 個不計分的預熱請求（見 `api/bench/bench.py` 的 `WARMUP`）
- `wrangler deploy` 回報的 Worker Startup Time 是 2.0–2.3 秒，是 Python Workers 在部署時建立記憶體快照的時間；冷啟動時訪客實際多等的時間另外由 bench 的冷連線延遲反映
- 結論：暖機與冷啟動都在修訂後的預算內；可信的是最後一列，前面各列的暖機樣本都有 tail 漏收的問題
- 壓測改打獨立的 staging Worker（`meiou-api-staging`，有自己的 D1 與 KV），因為 `wrangler tail` 看不到版本預覽網址

## 9 費用原則

可以綁卡（Cloudflare Zero Trust 開通需要），但不能產生任何費用；採用的服務超過免費額度時都是直接報錯，不會計費：Workers、D1、KV

## 10 首屏與作品

- 開場順序維持：Intro 入場動畫 → Hero 問候 → 3D 展間 → 作品列表
- 從本站其他頁面連進來（例如切換語言）不播 Intro：`public/theme-init.js` 在第一次繪製前看 `document.referrer` 是否為本站，是就不升起布幕；重新整理時若瀏覽器保留原本的外部 referrer，用 Navigation Timing 認出是重新整理，播縮短版（預覽窗格的 `location.reload()` 會把 referrer 換成本頁，結果是整段跳過；各瀏覽器手動重新整理的行為未逐一實測 [不確定]）；都不寫瀏覽器儲存（2026-12-02，取代原本的 sessionStorage）
- CV 放進 Hero 問候之後，用文字排版與 hover 動畫呈現；Hero 內再分兩層
  - 直接顯示：Alan Su、定位句、`3+ years · .NET / TypeScript / React / Python`、`Taipei (UTC+8) · Open to remote`、Download CV、Contact
  - 展開顯示：經歷時間軸（雇主匿名，XYZ 一行）、每項技能用在哪裡、學歷（NTUB 資管系在學、資策會 C# 就業班）、Before software（6 年陸軍航空 AH-1W 保修，一句話）、工作授權
- 定位方向：以作品為主，例如 `Fullstack Engineer, building expressive web products.`；用字之後在後台改
- 展開互動：桌機 hover 浮出 popover、點擊固定、`Esc` 或點外面收起；手機點擊展開成抽屜；`Tab` 等同 hover、`Enter` 等同點擊；動畫 200 ms 內，`prefers-reduced-motion` 時直接出現
- 展開內容寫在預先渲染的 HTML 裡，只是預設隱藏
- Download CV 直接下載目前語言的 PDF
- 2026-12-03 實作（第 3 段 PR 5，`src/features/cv/`）：逐項展開，第一層每個事實是一個按鈕，各開一張卡片：年資開經歷、學歷與 Before software，每個技能開用在哪裡，地點開工作授權；卡片是原生 Popover API（`popover="auto"`），點擊固定、`Esc`、點外面與開另一張由瀏覽器處理，同一時間只開一張；hover 與鍵盤聚焦的預覽由 `card.ts` 的小狀態機負責（closed、peek、pinned），預覽中點擊會固定而不是關閉
- 卡片用 anchor positioning 掛在事實旁，`anchor-scope` 讓六個事實共用一個 anchor 名稱，上下哪邊空間多就放哪邊，仍放不下就在卡片內捲動；寬度 40rem 以下，或瀏覽器缺 anchor positioning 或 `anchor-scope` 時，改成視窗底部的抽屜；開啟 180 ms，`prefers-reduced-motion` 時直接出現
- Download CV 等第 6 段的 PDF、Contact 等 PR 6 的聯絡表單上線時才加進 hero，現在不放假按鈕；工作授權寫「台灣籍、可遠端、海外駐點需簽證擔保」
- Contact（2026-12-03，PR 6）：hero 的動作列加一顆 Contact，開原生 `<dialog>` 表單，不另開頁底聯絡區塊（使用者選擇）；Turnstile 的 script 在第一次打開時才載入，沒打開表單的訪客不載任何第三方 script；1280 寬時 GitHub 按鈕換到第二行，按鈕與數字仍在第一屏內（數字底部 753px，與加按鈕前相同）
- 第一屏（2026-12-03）：加了 CV 之後，1280×800 與 1366×768 的按鈕與數字被擠出第一屏；縮小 hero 的間距，問候語字級加上視窗高度的上限 17svh（800 高時 146→136px，1080 高以上不變），四個常見桌機尺寸的按鈕與數字都在第一屏內；1280 與 1366 的 Scroll 提示仍在第一屏外，要放進去得把問候語縮掉三成，海報感太弱，不採用
- 作品先維持 9 個；Pokémon 系列之後整併成一個站時再調整精選
- 2026-12-10 決定（使用者選擇「A 放作品集」）：縮圖由本站拍與存放（`public/og/<repo>.jpg`，1200×630，網址固定），各站用 `og:image` 指向它，本站自己的是 `susx-meiou.jpg`；卡片改成同樣的比例；只有 `/og/*` 放寬 `Cross-Origin-Resource-Policy`；拍成一片空白不收，保留舊圖；代價是各站的縮圖依賴本站在線。之後分段做：後台手動觸發、12 站加標籤、沒有 `og:image` 的新站不上架
- 2026-12-10 實作（後台手動觸發）：排程維持每週（使用者先說改每年，看過說明後保持原頻率），每週只拍沒有圖的；後台「網站縮圖」可重拍單一站或所有過期的（repo 在上次拍圖後 push 過），沿用發布按鈕的 token 觸發 `sync.yml`。CI 沒有 GPU 也沒有中文字型：workflow 安裝 `fonts-noto-cjk`，缺字型整次停下；軟體繪圖會畫錯的兩站（3D 展間、Gym Leaders，2026-12-10 逐站目視）列在 `NEEDS_GPU`，只在本機拍；清單拿掉的 repo 連圖一起刪
- 2026-12-10 實作（上架把關）：12 站都已指向本站代管的圖之後，`pnpm sync` 只讓有 `og:image` 的新站上架；已上架的不因抓取失敗或漏掉標籤而下架；收任何網址的 `og:image`，不限本站代管；公開的 Actions 紀錄不寫被擋下的私有 repo 名稱
- 2026-12-10 決定（使用者要「後台設定、重整就看到」）：Works / Practice 的分類存 D1（`placements` 表），meiou-admin 寫、meiou-api 公開唯讀，網站每次載入時讀，不用部署；`curation.ts` 的 `practice` 是預先渲染與讀不到時的預設，沒有列的新專案在 Works。代價：分類沒有 git 的修改紀錄、首頁多一個 API 依賴、首屏的兩個數字可能在讀回後變動；這個請求不帶 cookie 或訪客資料、API 不記錄，不屬於訪客紀錄（§14）
- 2026-12-11 實作（作品卡 `Summary / Technical`，使用者在三案中選「每張卡寫自己的技術面」）：只有大卡有切換，Practice 的小卡沒有；技術面是 `curation.ts` 的 `stack`（專有名詞，不翻譯）加 `project.<repo>.tech` 一句，由 Claude 讀各 repo 撰寫；兩面疊在同一格，切換不改卡片高度；不記住選擇、不送追蹤事件；沒有沿用案例資料，因為五個寶可夢網站共用一個案例，切了看不出差別；§2 的「問題 → 結果」與宣傳片仍未做

## 11 多語系與翻譯

- 語言與選單順序：`en-US`（預設，網址 `/`）→ `en-GB` → `zh-TW` → `ja` → `fr` → `it` → `es` → `nl` → `de`；其他語言用路徑前綴，例如 `/ja/work/fovea`
- 每頁輸出 `hreflang`；依瀏覽器語言提示可以切換，但不自動跳轉
- D1 文字表 `(key, locale, text)`，加語言不改 schema
- 翻譯流程：`en-US` 是唯一的來源語言；每筆翻譯記錄翻譯當時原文的 hash，原文改了就標成 stale；`just translate` 交給 Claude Code 依術語表與各語言語氣指南翻譯，透過後台 API 寫回 D1，狀態 `machine`；人工看過改成 `reviewed`；不呼叫付費 API
  - 2026-12-09：改成發布流程裡的 claude-code-action 翻譯 en-US 改過的鍵，直接寫回 repo 的 JSON，不經 D1（見第 7 節內容發布流程）；在後台改翻譯頁的文字，狀態改成 `reviewed`
- `machine` 語言依語言設定：上線並標示 machine-translated，或不上線；初始值：`en-US`、`en-GB`、`zh-TW` 檢查後上線，`ja` 先不上線，`fr`、`it`、`es`、`nl`、`de` 上線並標示
- 日文字型要切子集
- 2026-12-02 實作（第 3 段 PR 4）：文字先放 repo 的 `src/i18n/messages/<tag>.json`（後台上線後由發布流程把 D1 匯出成同樣的 JSON）；不加 i18n 套件，route loader 依網址載入該語言的字典，預先渲染時每頁只帶自己的語言（Next.js 官方 i18n 指南的字典做法）；`t()` 的鍵有型別，日期用 `Intl`
- 每筆翻譯存成 `{ text, source, status }`：翻譯寫成純字串，`pnpm i18n` 記下當時 en-US 原文 SHA-256 的前 8 碼並標成 `machine`；`scripts/i18n.test.ts` 在缺鍵、多鍵、原文已變（stale）或 placeholder 不一致時失敗
- 網址：en-US 在 `/`，其他語言是 `/<tag>/`，帶結尾斜線，因為 Cloudflare 靜態資源的 `auto-trailing-slash` 會把 `/<tag>` 轉址到 `/<tag>/`，canonical 與 hreflang 指向不需要轉址的網址；`/en-US` 與未上線的語言回 404
- 靜態 404 頁只有根目錄一份，用來源語言 `en-US`（2026-12-02）：Cloudflare 會送出路徑上最近的 `404.html`，所以每個語言的路徑都拿到這一份；每種語言各放一份要多一支產生器，404 流量少，先不做；`scripts/i18n.test.ts` 檢查它宣告的 `lang` 與內文都是來源語言
- zh-TW 沿用原本網站的排法：大寫標籤（Works、Enter）維持英文並標 `lang="en"`，內文、副標題與 aria-label 用中文；其他語言全部翻譯
- 專案說明與展品說明改為 `project.<repo>` 與 `piece.<id>`，各語言一份；每週同步只會為新專案帶入網站 meta 的說明作為暫時文字，既有專案的說明不再隨同步改變
- 瀏覽器語言提示不記住「關閉」，因為隱私聲明承諾瀏覽器只保存訪客自己選的深淺色；`ja` 已翻譯但不上線，為了符合「檔案不用 U+3002」的規則，日文與中文句子以「：」「；」「、」連接，`ja` 上線前要人工檢查語感
- header 的語言切換（2026-12-02）：按鈕是語言圖示加目前語言代碼（ZH、FR），點開的面板用瀏覽器原生 Popover API，`Esc`、點外面或再按一次都會收起，不需要腳本也不需要行內樣式（CSP）；面板列出所有上線語言，各用自己的語言書寫並附語言標籤；每個選項是一般連結，帶上讀者目前所在區塊（例如 `/fr/#works`），在頁首時就開新語言的頁首；面板繼承 header 的配色，所以在畫廊上方也跟著變深；footer 的語言清單與機器翻譯說明保留

## 12 案例頁章節

- 必填：Overview、Architecture、Decisions、Results
- 選填：Problem、Constraints、Hard parts、Next；沒有內容就從網頁與投影片省略
- 固定順序：Overview → Problem → Constraints → Architecture → Decisions → Hard parts → Results → Next；數字鍵依這個順序跳章
- Decisions 每項寫「選了什麼、放棄了什麼、為什麼」
- 每章分頁面內容與講者備註
- 2026-12-04 實作（第 4 段 PR 1）：結構在 `src/features/cases/`（`case.ts` 型別與章節順序、`cases.ts` 案例清單），文字在訊息檔的 `case.<slug>.*`，沿用 `pnpm i18n` 翻成各語言；網址 `/work/<slug>/`（其他語言在 `/<tag>/work/<slug>/`），每個語言 × 案例預先渲染；每頁只帶自己案例的文字，首頁不帶任何案例文字；架構圖是幾條「線」，每條是一串專有名詞（不翻譯）加上一句翻譯過的說明；案例頁不播開場；內容由 Claude 讀 repo 撰寫、使用者不審查（使用者選擇，2026-12-04），所以每句都要能追溯到程式碼、git 紀錄或文件，沒有依據的數字不寫；私人 repo 的案例不放原始碼連結，`cases.test.ts` 檢查
- 2026-12-04（第 4 段 PR 2）：Fovea 案例；作品卡片與表格列有案例的，多一個「Case study」連結（站內連結，與原始碼連結一樣是 stretched link 的兄弟元素）；清單檢視整列是一個連結，不能再巢狀連結，暫不加；站內換頁回到頁首改成立即跳轉，不等字型、不走 `scroll-behavior: smooth`
- 2026-12-04（第 4 段 PR 3）：YI·64 案例，取材自 repo 的 README、`worker/` 的設定與註解、`specs/divination/`，測試數字是在最後一個 commit 實際執行的結果；沒有寫進 repo 的下一步，所以不設「下一步」一章
- 2026-12-04（第 4 段 PR 4）：五個寶可夢網站合成一個案例 `/work/pokemon/`，依時間把架構的演進排成五條線；五張作品卡片都連到它；「Visit」指向最新的小智網站；`pokemon-challenger` 不在作品頁上，不納入；`pokemon-ash` 的 README 是舊的，以實際目錄與 CI 為準

## 13 設計 token

- 三層：Primitive（原始值）→ Semantic（語意，分淺色與深色，另有兩個主題共用的角色）→ Component（選用）；功能模組只讀第 2、3 層，Stylelint 擋樣式表直接讀 primitive
- 涵蓋顏色、字級、字距、圓角、陰影、緩動、線寬與 z-index；動畫時長不做 token，因為進場的編排需要自由的延遲
- 單一來源 `src/theme/tokens.ts`，自寫的小型產生器（`scripts/tokens-css.ts`，`pnpm tokens`）寫出 `src/theme/tokens.css`（Tailwind `@theme inline` 與 CSS 變數）並進 git，`scripts/tokens.test.ts` 在兩者不同步時失敗；TS 端直接 import 物件（three.js、canvas，之後的 Remotion、PDF 與 PPTX）；2026-12-02 決定不用 Style Dictionary：出口只有 CSS 與 TS，用不到它的多平台轉換；大型 design system 的做法是 Style Dictionary 加產物進 git（GitHub Primer、Atlassian），這裡沿用「產物進 git、檢查是否過期」的那一半
- 命名照 DTCG 群組路徑以 `-` 串接（`metal.dark.hi` → `--metal-dark-hi`），之後要換 Style Dictionary 只需從 `tokens.ts` 多輸出一份 DTCG JSON；DTCG 2025.10 已於 2025-10-28 發布為第一個穩定版（Final Community Group Report，不在 W3C 標準軌道上）
- 搬遷時零視覺變化：token 帶原值，n px 換成 n/16 rem，1px 線與 1.5px 外框保留 px 並成為 `--hairline`、`--outline-width`；驗證方式是全頁 computed style 前後比對（淺色、深色）加上把 token 值代回後與舊樣式表逐條比對
- TSX 只收重複出現的任意值（`text-label`、`tracking-20`、`shadow-frame` 等），單次的版面值留著；`cn()` 由 `tokens.ts` 得知這些自訂刻度，否則 tailwind-merge 會把 `text-label` 當成文字顏色合併掉
- 進 `pnpm lint` 的規則：Stylelint 18 擋色碼、具名色、數字色彩函式、直接讀 primitive、px、非 `--z-` 的 z-index、`cubic-bezier()`（`tokens.css` 除外）；ESLint 擋 `src/theme` 以外的色碼字串、色彩函式字串與 `0xrrggbb`

## 14 追蹤與隱私

- 不設 cookie、不用 localStorage 辨識訪客、不存 IP；組織名稱在請求當下取得就存
- 2026-12-10 決定（使用者選擇，取代下面的「不放同意橫幅」）：每位訪客都先問，不分地區；按「同意」前 beacon 什麼都不送
  - 橫幅貼在視窗底部（`position: sticky`，不蓋住頁尾），「同意」與「不同意」一樣大；列印時不出現；開了 `DNT`／`Sec-GPC` 的瀏覽器與後台分頁不問
  - 同意之後紀錄從進站那一頁開始（含追蹤連結代碼）和當下開著的案例；之前關掉的作品、下載過的檔案不補送
  - 回答存在 localStorage 的 `consent`，只問一次，隱私權聲明裡可以改；改成不同意就停止送，已記下的照保存期限
  - 代價：沒按同意的訪客不進儀表板，追蹤連結的「第一次開啟」通知也不會發；按同意前切換語言或重新整理（整頁載入）會丟掉追蹤連結代碼
  - 事件要等 `open` 送達才送：API 會丟掉「還沒看到 open 的造訪」的事件，而案例頁的 effect 比 root 的先跑，直接落地的案例瀏覽原本很可能沒被記到
- 2026-12-22 決定（使用者選擇方向 B）：歐洲經濟區的訪客不詢問也不記錄，取代上面的「不分地區」
  - 原因：嚴格讀 GDPR Art 3(2)(b)，記錄歐盟訪客的行為就適用整部 GDPR，含指定歐盟代表人（Art 27），要付費 [不確定：適用與否由主管機關認定；不是法律意見]
  - API 依 Cloudflare 給的國家判斷（`api/src/meiou/features/tracking/region.py`，含歐盟的海外領地；判斷不出國家與 Tor 也不記錄），`GET /api/beacon/region` 回答能不能問，`POST /api/beacon` 不論頁面怎麼做都丟掉該區的紀錄
  - 頁面拿到明確的「可以」之前不顯示橫幅、不送 beacon；API 讀不到時一律不問（本機預覽因 CORS 也看不到橫幅，要驗證時用本機 Worker 加 `VITE_API`）
  - 代價：歐盟的應徵看不到有沒有被開啟；英國與瑞士有類似法律但不在本次範圍，仍照原流程詢問
  - 橫幅與聲明同時補齊告知內容：誰收、為什麼、記什麼、可撤回、依據、權利、資料存放地；聯絡表單連到聲明
- 瀏覽器裡只保存訪客自己選的深淺色（`localStorage` 的 `theme`），不會送出；隱私聲明照實寫出這一項，`src/features/privacy/notice.test.ts` 檢查原始碼裡只有主題用到瀏覽器儲存，其他功能要用就先改聲明（2026-12-02）
- 2026-12-09：後台模式在 Alan 登入後，於那個分頁的 sessionStorage 記一個標記（`src/features/admin/flag.ts`），關掉分頁就消失，訪客的瀏覽器不會有；隱私權聲明 9 種語言加 `privacy.never.p3`，`notice.test.ts` 只准這個模組用 sessionStorage，並檢查每種語言都提到它
- 同一次造訪用追蹤連結 slug 加上只存在記憶體的頁面工作階段 ID 串起來
- 有 `DNT` 或 `Sec-GPC` 就不記錄；造訪細節保留 180 天，每天的排程在刪除前先彙總進 `monthly_totals`（月份 × 網路類型 × 國家 × 語言，不含組織名稱與時間點），彙總與刪除是同一筆交易；彙總永久保留；頁尾放隱私權聲明；不放同意橫幅（2026-12-10 起改放，見上）
- 追蹤連結是隨機代碼（`?r=k3f9x2`，6 碼，不含易混淆字元），前端送出 `open` 之後把代碼從網址列拿掉
- 第 2 段不做通知；第一次開啟的通知與聯絡表單的通知留到第 5 段決定管道（`workers.dev` 沒有網域，用不了 Cloudflare 的寄信）
- 2026-12-09 決定（使用者選擇）：通知走 Discord webhook（`api/src/meiou/kernel/notify.py`，Worker secret `DISCORD_WEBHOOK_URL`，只設在正式環境）
  - 事件：聯絡表單的新訊息、追蹤連結第一次被開啟、發布成功或失敗；另外每次登入後台都發一則，偵測帳號被盜用
  - 只送摘要：訊息只有編號與語言；第一次開啟是連結標籤、網路的組織與國家、語言；訪客送來的語言標籤不合格式就不放，其他值跳脫 Discord 的 markdown，並關掉 mention 與連結預覽
  - 在回應送出之後才送（FastAPI 背景工作，由 entrypoint 的 `wait_until` 撐住），訪客不用等 Discord；只送一次，失敗只記 log、不重試：Discord 會對共用 IP 的連續請求暫時封鎖（HTTP 429 或 Cloudflare 1015），重試只會讓封鎖更久；D1 的資料不受影響
  - 隱私權聲明「誰看得到」加一段說明 Discord 收到什麼，9 種語言一起改，`notice.test.ts` 檢查每種語言都提到 Discord
- 聯絡表單移到第 3 段，跟首屏的 Contact 與 Turnstile 一起做
- 聯絡訊息保存 365 天，每天的排程刪除超過的（使用者選擇，2026-12-03）；隱私聲明新增「如果你寫信給 Alan」一節，寫出送出的欄位、保存天數，以及打開表單才載入 Cloudflare Turnstile；`notice.test.ts` 比對聲明與 API 的保存天數
- CSP 為 Turnstile 開 `script-src` 與 `frame-src` 的 `https://challenges.cloudflare.com`（Cloudflare 文件列的兩項）；本機用正式 `_headers` 跑過，沒有違規
- 2026-12-04 起案例頁與報告模式也送事件，儀表板「看了哪些案例」「是否進入報告模式」才有資料：打開案例頁送 `view`、離開送 `leave` 加停留時間，`target` 是 `case/<slug>`（作品是作品 id，兩者分得開）；投影片開始時觀眾視窗送一次 `present`，`target` 是案例 slug 或 `overview`，講者視窗不送；隱私聲明「一次造訪記錄什麼」同步改寫，更新日期改為 2026-12-04
- 法規判斷不是法律意見 [不確定]
- 2026-12-09 使用者問到歐盟的 cookie 橫幅：網站不設 cookie，深淺色是訪客主動選的介面設定，一般認定不需要同意（第 29 條工作小組意見書 04/2012 的介面客製豁免）；灰色地帶是 beacon：EDPB Guidelines 2/2023（2024-10 定稿）把 ePrivacy 第 5(3) 條擴大到 cookie 以外的追蹤像素、追蹤連結等技術，最嚴格的讀法下沒有 cookie 也可能需要同意 [不確定：沒讀到定稿全文]；追蹤連結對應到特定招募者，在 GDPR 下算個資，合法基礎主張正當利益；當時維持不放橫幅，2026-12-10 使用者決定要放（見本節開頭）
- 儀表板：
  - 每個追蹤連結：第一次開啟時間、次數、組織、看了哪些案例與停留時間、下載 CV 與語言、是否進入報告模式、是否送出聯絡表單
  - 漏斗：開啟 → 看到作品 → 案例頁 → 下載 CV 或聯絡
  - 整體：語言比例、案例熱門度、已識別公司與一般網路的比例
  - 追蹤連結第一次被開啟時發 Discord 通知
- 沒有追蹤連結的訪客只記整體統計
- 2026-12-09：Cloudflare 的 `asOrganization` 對部分組織（TWNIC 註冊、名稱後面接中文地址的）給的是 UTF-8 被當成 Windows-1252 讀的亂碼，Windows-1252 沒有字元的位元組還被換成空白，無法完整還原；meiou-api 的 `kernel/edge.py` 與 meiou-admin 的 `edge.ts` 讀進來時先還原：位元組能讀成 UTF-8 就用還原的文字，掉了位元組就保留亂碼前的部分（例如只留英文名稱），前面什麼都沒有才用 U+FFFD 標出遺失的字；本來就是拉丁字母的名稱（`Société Générale`）不動

## 15 尚未決定

- 經歷、成果的實際文字：Alan 從後台填原始描述，再改寫成 XYZ；2026-12-03 先依 2025 履歷的事實寫了 en-US 草稿（`cv.*` 訊息，雇主匿名），沒有量化成果，Y 等 Alan 補數字，不自行編寫；同日 Alan 審過英文草稿，照此上線，其他語言仍是機器翻譯；2026-12-10 三條經歷加上數量（使用者決定），之後的修改在後台做
