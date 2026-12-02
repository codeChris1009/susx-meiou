# susx-meiou

## Git

- commit 前先跑 `git diff --cached --stat`，確認暫存區只有這個 commit 要的檔案：`git commit` 提交的是整個暫存區，不只剛 `git add` 的那幾個
- 刪檔用 `rm`，到要提交的那個 commit 才 `git add`：`git rm` 會立刻放進暫存區，下一個 commit 就會一起帶走
- 為什麼：2026-12-02 PR #10 的第一個 commit 本來只改進場延遲，卻帶走了先前 `git rm` 的 `index.html` 與 `src/main.tsx`，單獨無法建置，最後只能 squash 合併
