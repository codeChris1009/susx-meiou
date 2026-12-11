# susx.meiou

susx 的作品集：每一個 GitHub repo 裡有線上前端的專案，集中在一頁，點了就能打開。

**https://susx-meiou.susx.workers.dev**

meiou = Latin _mei_ + Greek _μου_，兩個都是「我的」。

## 運作方式

```
GitHub API ──pnpm sync──▶ src/data/projects.json ─┐
各站首頁  ──pnpm shots─▶ public/og/*.jpg        ──┼─▶ react-router build（預先渲染）─▶ Cloudflare Workers（純靜態資源）
手寫的取捨 ────────────▶ src/features/projects/curation.ts ┘
```

- **`pnpm sync`**（[scripts/sync.ts](scripts/sync.ts)）：列出自己擁有的 repo，跳過 fork、封存與 `SYNC_EXCLUDE` 列出的 repo，
  用 homepage → 成功的 deployment → GitHub Pages 的順序找出網站網址，再抓網站自己的 `<title>` 與 meta description。
  清單沒變就不寫檔；一次少掉一半以上的專案會直接失敗，因為那通常是 token 權限出了問題
- **`pnpm shots`**（[scripts/shots.ts](scripts/shots.ts)）：用本機的 Google Chrome 幫各站和本站拍 1200×630 的圖到
  `public/og/`（各站可指向它當 `og:image`），拍成一片空白就不收，首頁是進場畫面的站照 [shot-views.ts](scripts/shot-views.ts) 走到指定畫面再拍。預設只拍還沒有圖的（每週的
  sync 就是這樣跑）；`--stale` 加拍上次拍完後 repo 又 push 過的，`--all` 全部重拍，`pnpm shots <repo>` 只重拍指定的；清單裡沒有的 repo
  會一起拿掉它的圖。平常從後台的「網站」面板按；列在 [pictures.ts](src/lib/pictures.ts) `NEEDS_GPU` 的站在 CI 的軟體繪圖下會畫錯，
  只能在有 GPU 的電腦拍好再提交
- **[curation.ts](src/features/projects/curation.ts)**：練習區（`practice`）、
  主區排序（`order`）、顯示名稱與技術名詞（`overrides`）；大卡可以切換 `Summary / Technical`：技術面是 `stack` 加上訊息 `project.<repo>.tech`，兩者要一起有。sync 找到的新專案會自動出現在主區最後面，前提是網站有 `og:image`；沒有的先不上架（已上架的不受影響），Actions 會留一則警告，私有 repo 只報數量、不寫名稱；慣例是指向本站代管的圖：`<meta property="og:image" content="https://susx-meiou.susx.workers.dev/og/<repo>.jpg">`，上架時同一次 sync 就會拍好；後台的「網站」面板可以改任一專案放在 Works 或 Practice：
  選擇存在 D1，網站每次載入時向 meiou-api 讀，重新整理就生效；`practice` 是預先渲染和讀不到時用的預設
- 私有 repo 只放網站連結，不放原始碼連結；離線的網站不顯示

## 指令

| 指令                                  | 做什麼                                       |
| ------------------------------------- | -------------------------------------------- |
| `pnpm dev`                            | 本機開發                                     |
| `pnpm check`                          | 格式、lint、型別、測試、build，CI 跑的就是它 |
| `GH_TOKEN=$(gh auth token) pnpm sync` | 用自己的 gh 登入重新掃描 GitHub              |
| `pnpm shots`                          | 截新網站的圖（`--stale` 加拍更新過的）       |
| `pnpm tokens`                         | 改完 `src/theme/tokens.ts` 後重寫 tokens.css |
| `pnpm i18n`                           | 改完翻譯後記下各筆翻譯對應的英文原文         |

## 自動化

- **預先渲染**：React Router 框架模式（[react-router.config.ts](react-router.config.ts)）在 build 時把首頁的每個上線語言（`/`、`/zh-TW/` 等，見 [locales.ts](src/i18n/locales.ts)）畫成完整的 HTML，
  瀏覽器載入 bundle 後再接手（hydration）。接手用的兩段內聯 script 由 [scripts/csp.ts](scripts/csp.ts) 算出 sha256，寫進
  `build/client/_headers` 的 CSP，所以 CSP 仍然不允許任何其他內聯 script；元件不能用 `style` 屬性（預先渲染會寫成 HTML 屬性，
  被 `style-src 'self'` 擋下），動態樣式要從 JS 設定（例：`useReveal` 的延遲）
- **CI/CD**（[ci.yml](.github/workflows/ci.yml)）：PR 與 push 都跑 `pnpm check`；main 上通過後，把通過檢查的那份
  `build/client/` 原封不動部署到 Cloudflare（不重新 build），再對線上站做 smoke test（連同延遲載入的展間 chunk 與畫作），失敗就 rollback
- **Sync**（[sync.yml](.github/workflows/sync.yml)）：每週一 09:17（台北）重掃 GitHub 並截新圖，有變動才 commit，
  再觸發 CI/CD 部署；Actions 頁面的 Run workflow 可以隨時手動跑
- **Publish**（[publish.yml](.github/workflows/publish.yml)）：後台的草稿寫進 `src/i18n/messages`，en-US 改過的鍵由 Claude 翻譯
  其他語言；`pnpm check` 通過後 commit 到 main、觸發 CI/CD 部署，再用 Discord 通知結果；從後台的「發布」面板啟動（token 設定
  見 [admin/README.md](admin/README.md)），或在 Actions 頁面按 Run workflow，勾 `dry_run` 只翻譯與檢查，不 commit、不刪草稿

## Setup

Repository secrets（Settings → Secrets and variables → Actions），都不另外花錢：

| Secret                    | 怎麼拿                                                                                                                                                                |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`    | Cloudflare → My Profile → API Tokens → Create Token → 範本「Edit Cloudflare Workers」，另加 D1 的 Edit 權限                                                           |
| `CLOUDFLARE_ACCOUNT_ID`   | Cloudflare → Workers & Pages 右側欄的 Account ID                                                                                                                      |
| `SYNC_TOKEN`              | GitHub → Settings → Developer settings → Fine-grained tokens：Repository access 選 All repositories，權限只給 Metadata、Contents、Deployments、Pages 的 **Read-only** |
| `CLAUDE_CODE_OAUTH_TOKEN` | 在自己的電腦跑 `claude setup-token`（需要 Claude 訂閱，翻譯用訂閱的額度），再用 `gh secret set CLAUDE_CODE_OAUTH_TOKEN` 貼上；效期一年，過期後發布停在翻譯那步        |
| `DISCORD_WEBHOOK_URL`     | Discord 的 Webhook 網址；頻道可以跟 meiou-api、meiou-admin 的通知同一個，但另外建一個 Webhook，外洩時只要刪這一個                                                     |

Repository variable（同一頁的 Variables 分頁）：

| Variable       | 值                                                                                        |
| -------------- | ----------------------------------------------------------------------------------------- |
| `SYNC_EXCLUDE` | 不要上站的 repo 名稱，逗號分隔；本機放在 `.env.local`（已 gitignore），不寫進公開的原始碼 |

`SYNC_TOKEN` 不能用內建的 `GITHUB_TOKEN` 代替：它只看得到這個 repo，私有 repo 的作品會從站上消失

後台 Worker meiou-admin 不用新的 repository secret；它的 Cloudflare Access 與 secrets 照 [admin/README.md](admin/README.md) 設定

## 設計

**Token**（[tokens.ts](src/theme/tokens.ts)，唯一來源）：分三層，原始值（primitive）→ 語意（semantic，淺色與深色各一份）
→ 元件（component）；功能模組只讀後兩層；改完 token 跑 `pnpm tokens` 寫出 [tokens.css](src/theme/tokens.css)
（Tailwind `@theme` 與 CSS 變數），[tokens.test.ts](scripts/tokens.test.ts) 在兩者不同步時失敗，也確保 404 頁只用色票裡的值

`pnpm lint` 用 Stylelint 擋樣式表裡的色碼、px、非 token 的 z-index 與 cubic-bezier，用 ESLint 擋 `src/theme` 以外的色碼字串

**色票**：兩種材質；中性色是 50–950 共 11 階的暖色階，全部落在金屬的色相（oklch 86°），從象牙紙到墨，沒有純白也沒有純黑；
淺色模式是紙上的墨，深色模式反過來；金屬是三段漸層加最亮面：深色模式是香檳到暖灰，淺色模式是同一塊金屬的暗面

shadcn `radix-nova`；圓角一律 `--radius: 0.35rem`（直角帶一點圓，只有狀態圓點是圓的）。字體分工：英文與數字一律 Geist，
中文 Noto Sans TC（自架、unicode-range 切片，只下載頁面用到的字），花體字 Stalemate 只用在進場字標、展間名牌與頁尾簽名（自架、只有 Latin）。

**進場動畫**（[src/features/intro](src/features/intro)）：標記寫在 [src/root.tsx](src/root.tsx) 的 HTML 外框裡，隨預先渲染的頁面一起送出，bundle 還沒執行就先畫出來。品牌標記與
花體字標由下往上注入金屬，進度曲線是慢、中、快、慢（首次 3.4 秒）。火花參照 3d art 展間的進場：香檳金圓形光點直線飛出、減速、縮小淡出，
隨填滿越噴越密、越遠；100% 時從標記放煙火並從外框甩出帶冷色光暈的火花（canvas + 固定大小的粒子池，位置只由年齡決定，掉幀不亂飛）。
到 100% 不會自己離開：等訪客按 ENTER（點任何地方、Enter 或 Space 也行），ENTER 爆出火花、標記上浮淡出，幕布從中心開出柔邊光圈，
後方的首頁由失焦拉回清楚。等待時整頁 `inert`、動畫迴圈休眠；進度是誠實的（時鐘停在 80% 等首次 render 與字體）；bundle 載入失敗時 8 秒後 CSS 自動收起。

**首頁**（[src/features/hero](src/features/hero)）：Hello world 輪播二十四種語言，含提非納文、喬治亞文、藏文、韓文、希伯來文、
吉茲字母、希臘文、拉丁文與冰島文；換語言時用 decode 動畫（共用元件 [src/components/decode-text](src/components/decode-text)）：
字先散成新語言自己的字母（韓文是字母 ㄱㅏ、中文是注音、日文是假名），再由行首往後逐字解出；太長的一行（喬治亞文、藏文）自動縮到剛好放得下；
滑鼠停在這行上，游標旁會出現小提示，用英文與繁體中文標出是哪一種語言；Geist 與 Noto Sans TC 沒有的文字，由 `pnpm fonts:hello`
（[scripts/hello-fonts.ts](scripts/hello-fonts.ts)）從 Noto 與 Pretendard 只裁出用到的字，七個檔共約 38 KB（完整的藏文字型有 700 KB），
輪到該語言前先載好；語言、漸層色相、角度與停留時間各自從洗牌袋抽，不連續重複也沒有固定順序；下一行 Alan Su 沿用最初標題的金屬光掃
（metal-shine）與尺寸；進場後才開始，離開畫面就暫停，減少動態效果時停在英文

**作品與練習**（[src/features/projects](src/features/projects)）：同一份篩選狀態、三種呈現。GRID 是截圖卡片，TABLE 是可依任一欄排序、
表頭凍結在工具列下的規格表，LIST 是大字索引、滑過時截圖跟著游標。工具列（篩選字串、語言、分組、檢視、RESET）捲動時凍結在頁首下；
篩選、排序、分組都是 [collection.ts](src/features/projects/collection.ts) 裡有測試的純函式。

**精選展間**（[src/features/gallery](src/features/gallery)）：three.js 環形畫廊，九件作品圍著鏡頭、石材地面反射。作品上方是花體字標題，
下方是英文專案名稱與一行中文描述。three.js 獨立成 chunk，展間接近畫面才下載；只在看得到時算圖。要換展品：把 1200×800 的 WebP 放進
`src/assets/gallery/`，再改 [pieces.ts](src/features/gallery/pieces.ts) 的 `HANG`（`repo` 對應作品清單，連結跟著每週同步走；
`repo: null` 是不公開的作品，按 VIEW PIECE 在站內檢視窗打開，不附連結）。沒有 WebGL 時改用同一組按鈕切換的平面畫框。

**作品宣傳片**：有宣傳片的展品轉到正中央停穩、滑鼠又停在上面時，開始載入影片；鼠標照 3d art 展間的設計：
白色發光圓環加上冷藍光暈，會緩緩脈動，按下時縮小、變亮，還會噴出火花；載入時鼠標上的字變成 WAIT，旁邊有一個小的發光環形 loading
（共用元件 [src/components/spark-ring](src/components/spark-ring)），環的前端一路甩出火花；環照慢、中、快、慢的節奏繞一圈，
約 2.3 秒；影片緩衝到夠播之前不會繞滿；載入完成後，鼠標周圍爆出一圈火花，字回到 VIEW；影片從滑鼠所在的位置開一個圓、往外展開，
蓋滿整個畫框，聲音同時淡入；影片是貼在 3D 畫作上的材質，所以有聚光燈照著，地面也有倒影；播放中只要鼠標的外圈還碰到畫框就繼續播，
完全離開或影片播完，圓會收回成原本的畫；影片預設靜音，播放時右下角有 SOUND 可以開聲音；播過一次後右下角留著 REPLAY，按下就從頭重播；
鼠標上的字（DRAG、VIEW、WAIT）換字時用 decode 動畫；每件展品都一樣：點畫作或底部的 VIEW 先打開檢視，公開的作品在檢視底部才有 OPEN
連到網站，有宣傳片的作品在檢視裡直接看影片；九件展品都有宣傳片，各照產品自己的風格，展示實際的功能操作與畫面流程（[promo/](promo/README.md)）；
要加或重做：`cd promo && pnpm release <展品 id>`，網頁版 MP4 以展品 id 命名放進 `src/assets/promo/`；
系統設定「減少動態效果」時不會自動播放

**標題與按鈕**：標題英文大、中文小，不加標點；按鈕一律英文大寫，共用 [action.tsx](src/components/action.tsx)：hover 時字從下方換上、
底色由下往上填滿，按下回沉。頁面錨點集中在 [sections.ts](src/sections.ts)。系統設定「減少動態效果」時所有動態關閉。
