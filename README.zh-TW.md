# mango-mods

**邊用 Claude Code 邊練英文的 mod。**

eng-coach 把你打的提問變成英文練習。每則提問送出後，提示框上方出現一則提示（左邊一條藍色直線）：你用中文問的，它給這個問題的英文說法；你用英文問的，它給改過的句子。每則附一個重點和一句原因。值得記的按 `☆` 收藏，之後用間隔複習練回想。主對話看不到這些提示。

| plugin | 用途 |
|---|---|
| [eng-coach](eng-coach/README.zh-TW.md) | 每則提問送出後，提示框上方一則提示：中文提問給英文說法，英文提問給改過的句子，附一個重點和一句原因。用另一次 `haiku` 呼叫產生，主對話看不到。值得記的收藏起來做間隔複習（`/eng review`） |

mod 是用 JS/TS function hooks 寫成的 Claude Code plugin：可以在提示框上方畫一行 band、在對話旁開 pane、對 session 事件做反應。這個 repo 是 plugin marketplace，結構和官方 [claude-code-playground/claude-code/mods](https://github.com/anthropics/claude-code-playground/tree/main/claude-code/mods) 一樣，每個 plugin 一個目錄。

> English: [README.md](README.md)。eng-coach 的中文說明在該目錄的 `README.zh-TW.md`。提示的句子是英文；重點、原因，以及 `OK` 那行和沒檢查到那行是繁體中文。指令和按鈕文字是英文。

## eng-coach

![eng-coach 循環：送出提問，另一次 haiku 呼叫只拿到這則提問，Claude 還在回答時提示就出現在提示框上方，收藏後 1、3、7、14 天排進間隔複習，/eng review 再出這題](docs/assets/eng-coach-loop.svg)

```
你打：這個 hook 為什麼在 -p 模式下不會觸發？
▌ > [EN] Why doesn't this hook fire in -p mode?      ☆ ×

你打：How to make the test not flaky when it depend on network?
▌ > [FIX] How can I make this test less flaky when it  ☆ ×
▌         depends on the network?

你打：Could you review my pull request when you have time?
▌ [OK] 這句不用改                                     ×

▌ eng-coach：這則沒有檢查到（模型逾時或回覆讀不懂）   ×
```

- 左邊一條藍色直線，沒有整圈框；`EN`（中文提問）或 `FIX`（英文提問）標籤反白，句子是粗體。
- 英文句子不用改時，顯示一行綠色的 `OK`。模型逾時或回覆讀不懂時，顯示一行灰字，說這則沒有檢查到。
- 小模型的結果一回來（通常幾秒內）就畫在提示框上方，不等 Claude 回完；Claude 停下來之後繼續留著，直到下一則提問送出或按 `×`。Claude 還在回答時按鈕按不按得到，還沒實測。
- 檢查的對象：你親手打的提問，6 個漢字以上或 4 個英文字以上。略過：斜線指令、`!` 開頭的 shell 指令、貼上的程式碼或 log、判斷不出模式的中英混雜句子（規則見 plugin 的 README）。`claude -p` 完全不觸發。
- 點 `▸` 展開重點和原因，點 `☆` 收藏，點 `×` 收掉，`/eng last` 叫回來。要用鍵盤操作：`Ctrl+X` 再按 `Tab` 聚焦這一列。
- 收藏後 1 天到期。`/eng review`（一次 5 題）只給你當時的原句，你打自己的說法，再自己判斷：`y I had it` 往後排到 3、7、14 天；`n Missed` 退回 1 天。有收藏到期時，每天用 toast 提醒一次。

細節見 [eng-coach/README.zh-TW.md](eng-coach/README.zh-TW.md)。上面的動畫是手畫的概念圖，不是錄影；做法見 [docs/demo/](docs/demo/)。

## 需求

- Claude Code：自動測試（`claude plugin test eng-coach`）在 2.1.340 通過。其他版本沒有測過。
- eng-coach 不跑 shell 指令：`claude plugin validate --json eng-coach` 列出的 calls 裡沒有 `process.run`。

## 安裝

```bash
claude plugin marketplace add mangow314/mango-mods
claude plugin install eng-coach@mango-mods
```

設定都用指令：`/eng on`、`/eng off`、`/eng mode zh`、`en` 或 `both`；`/eng` 顯示目前狀態與用法。

## 費用與隱私

- 每則符合條件的提問多送一次給 `haiku`，不帶對話歷史，只送這一則提問和一段固定的規則。回想練習每題有打字就多一次比對，一輪最多多 5 次。
- 估算，沒有實測：每次輸入約 300 到 500 token，輸出上限 400 token。`/eng stats` 算呼叫次數，`/cost` 看花費。
- 呼叫走 Claude Code 的 `$.model.complete`，用你這個 session 本來的登入和帳號。不送任何第三方。
- 提示和你的原句只存在這台機器，在 Claude Code 給 mod 的本機儲存 `~/.claude/plugins/store/`（`eng-coach_` 開頭的那個檔）。`/eng clear` 清掉沒收藏的；`/eng clear all` 連收藏的一起清。計數器不含提問文字，兩種都會保留。

## 移除

```bash
claude plugin uninstall eng-coach@mango-mods
claude plugin marketplace remove mango-mods
```

`claude plugin disable eng-coach@mango-mods` 只停用、不移除。要刪掉存下來的提示和原句，先打 `/eng clear all`；移除 plugin 時會不會一起刪掉儲存檔，沒有測過。

## 回饋

這是我每天在用的個人專案。bug、「這裡看不懂」、點子都歡迎開 [GitHub Issues](https://github.com/mangow314/mango-mods/issues)。最有幫助的是：你的 Claude Code 版本、截圖，以及你原本預期看到什麼。

## 開發與發布

- 開發時直接載入目錄，不要用已安裝的副本（已安裝的 plugin 按版本快取）：`git clone https://github.com/mangow314/mango-mods`，再 `claude --plugin-dir ./mango-mods/eng-coach`。
- 檢查：在 repo 根目錄跑 `claude plugin validate eng-coach`、`claude plugin test eng-coach`。型別檢查要 `eng-coach/.claude-plugin/types/`（不進版控），要先互動式 `claude --plugin-dir ./eng-coach` 開一次才會產生。
- 發布：先調高 `eng-coach/.claude-plugin/plugin.json` 的 `version`，然後 commit、push，再跑 `claude plugin marketplace update mango-mods`，最後更新已安裝的版本。
- 安裝任何 mod 前，先看 `claude plugin validate --json` 列出的 hooks 和 calls 清單。
- 已下架的 plugin：repo-ledger、your-turn、away-receipt 只留在 git tag `archive/mods-before-cleanup`；sitrep 和 ctx-relay 不再維護，目錄還在這個 repo（那個 tag 裡也有），marketplace 也還列著。

## 授權

[MIT](LICENSE)，涵蓋這個 repo 裡所有 plugin。
