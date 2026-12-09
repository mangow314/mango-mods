# eng-coach

邊用 Claude Code 邊練英文的 mod。每一則提問送出後，提示框上方出現一則提示（左邊一條藍色直線）：你用中文問的，它給這個問題的英文說法；你用英文問的，它給改過的句子。每則附一個重點和一句原因。值得記的按 `☆` 收藏，之後用間隔複習練回想。主對話看不到這些提示，回覆的語言和格式都不變。

> English: [README.md](README.md)

## 兩個模式

中文提問（`zh` 模式）：

```
你打：這個 hook 為什麼在 -p 模式下不會觸發？
提示：
▌ > [EN] Why doesn't this hook fire in -p mode?      ☆ ×
```

英文提問（`en` 模式）：

```
你打：How to make the test not flaky when it depend on network?
提示：
▌ > [FIX] How can I make this test less flaky when it  ☆ ×
▌         depends on the network?
```

- 左邊一條藍色直線，高度跟著內容走；沒有整圈框，和 prismantis 的圓角框分得開。`EN`／`FIX` 標籤是藍底反白，句子是粗體。顏色跟著你的 Claude Code 主題。
- 句子一律完整顯示，太長就自動換行；`☆` 和 `×` 留在第一行右側。回想練習的題目也一樣。
- 點 `▸` 展開，多出三行：`重點：…`、`原因：…`、灰字 `[CEFR 項目]  eng-coach v版本`。再點一次收合。
- CEFR 項目只有三種，對到 CEFR 的語言能力量表：`Grammatical accuracy`（文法）、`Vocabulary range`（用字與搭配）、`Propositional precision`（意思有沒有說清楚）。目標等級 B2 到 C1。
- 英文句子已經正確又自然時，模型回「不用改」，這則不顯示。
- 點 `☆` 收藏（變成 `★`），再點一次取消。
- 點 `×` 收掉這則。你送出下一則提問時，舊的提示也會收掉。收掉的提示可以用 `/eng last` 叫回來。
- 要用鍵盤操作：`Ctrl+X` 再按 `Tab` 聚焦這一列。

## 什麼時候出現

- 只看你親手打的提問（終端機輸入或手機遙控）。背景通知、別的 session 傳來的訊息、排程都不算。
- 每一則符合條件的提問都會送去產生提示。
- 連續送出兩則提問時，只顯示後送那一則的提示；先送那則就算比較晚回來，也不會蓋掉。它還是會存進紀錄。
- 提示只畫在你提問的那個 session。開著好幾個 session 時，別的 session 看不到這則提示。
- Claude 正在工作時不畫，等它停下來才出現在提示框上方。
- 沒有畫面的 `claude -p`（例如夜跑）完全不觸發。
- 下面這些不觸發：
  - 斜線指令（`/…`）和 `!` 開頭的 shell 指令。
  - 太短：中文少於 6 個漢字，或英文少於 4 個字。
  - 像貼上的程式碼或 log：含 ```` ``` ````、超過 8 行、超過 800 字，或符號（`{}()[];=<>$\|` 和反引號）超過 15%。
  - 中英混雜但英文字母比漢字多一倍以上的句子（判斷不出是哪個模式）。

## 指令

指令的結果顯示在畫面角落的短暫提示（toast），不回給模型，不進主對話。

| 指令 | 做什麼 |
|---|---|
| `/eng` | 顯示版本、開關狀態與用法 |
| `/eng on`、`/eng off` | 開、關。從開著切到關掉才算一次關閉 |
| `/eng mode zh`、`/eng mode en`、`/eng mode both` | 只開中文模式、只開英文模式、兩個都開（預設） |
| `/eng review` | 回想練習，見下一節 |
| `/eng last` | 把最近一則提示叫回這個 session 的提示框上方 |
| `/eng stats` | 印出用量紀錄 |
| `/eng clear` | 清掉本機存的提示與原句，收藏的保留，計數保留 |
| `/eng clear all` | 連收藏的一起清掉，計數保留 |

開關和模式存在本機，所有 session 共用，換 session 也還在。

## 收藏與間隔複習

- 收藏的提示會排進間隔複習：收藏後 1 天到期。
- 回想練習時按 `y I had it`（答對），下次到期往後一格：1 天、3 天、7 天、14 天；到 14 天之後一直維持 14 天。按 `n Missed`（答錯）退回 1 天。
- 對錯由你自己判斷。
- 沒收藏的提示不排間隔複習，但仍可能被回想練習挑去補題。

## 回想練習（`/eng review`）

- 一次 5 題。先出已經到期的收藏（到期最早的先）；不足 5 題時，再從其他紀錄補上複習次數最少的（次數一樣挑最舊的）。
- 每題先只給你當時的原句，問 `In English?`（中文模式）或 `Better?`（英文模式）。
- 在那一列的輸入欄打你的說法，按 Enter；或按 `Show without typing` 直接看。你打的字只顯示在畫面上，不送給模型、不存檔。
- 接著顯示建議寫法和重點，你自己判斷：`y I had it`（想起來了）或 `n Missed`（沒想起來）。收藏的項目依這個答案排下次到期日。
- 5 題做完，toast 顯示想起幾題。

## 每天提醒一次

- 每天第一次開有畫面的 session 時，如果有到期的收藏，畫面角落會跳出一行 toast，例如 `eng-coach: 2 starred hints due for review today. /eng review`。
- 同一天只提醒一次。沒有到期項目的日子不提醒。
- `claude -p` 不提醒；`/eng off` 時也不提醒。
- 「一天」照這台機器的本地日期算。

## 用量紀錄

`/eng stats` 印出：

- `shown`：顯示過幾則提示（Claude 停下來、提示真的畫出來才算）。
- `expanded`：展開過幾則，括號裡是展開率。同一則提示收合再展開只算一次。
- `reviews`、`recalled`：做完幾次回想練習、總共想起幾題。
- `starred`、`due`：收藏了幾則、現在有幾則到期。
- `turned off`：`/eng off` 打過幾次。
- `model calls`、`failed`：呼叫小模型幾次、失敗或回覆讀不懂幾次。

這幾個數字用來判斷這個 mod 值不值得留：展開率很低、或常常被關掉，就該收掉或改做法。

## 提問文字送到哪裡

- 符合條件的提問會多送一次給 `haiku`，用 Claude Code 的 `$.model.complete`：走你這個 session 本來的登入和帳號，計入同一份用量。不帶對話歷史，只送這一則提問和一段固定的規則。
- 不送任何第三方，不連外部 API。
- 小模型的回覆只存在本機、只畫在提示框上方，不回到主對話。

## 本機存了什麼、怎麼清掉

- 存在 Claude Code 給 mod 的本機儲存（`$.store`），各 session 共用。
- 存放的目錄是 `~/.claude/plugins/store/`。用 `--plugin-dir` 載入時，檔名是 `eng-coach_inline-<一串編號>.json`；從 marketplace 安裝時檔名可能不同，找 `eng-coach_` 開頭的那個檔。
- 存的東西：
  - 設定：開關、兩個模式。
  - 計數器：上一節的數字。
  - 哪一天提醒過（`remindedOn`）。
  - 最近 200 則沒收藏的提示，加上所有收藏的提示：時間、模式、**你的原句**、建議句、重點、原因、CEFR 項目、有沒有顯示過、有沒有展開過、複習過幾次；收藏的另外記複習到第幾格、下次哪天到期。
- 你的原句會存在本機（回想練習要用）。在工作環境用時，提問裡可能有公司資訊；它不會離開這台機器，但會留在本機儲存裡。
- `/eng clear` 清掉沒收藏的提示與原句；`/eng clear all` 連收藏的一起清。計數器不含提問文字，兩種都會保留。

## 多吃多少用量

估算方式，沒有實測：

- 每次呼叫的輸入：規則約 1,000 字元（約 250 token），加上你的提問（通常 20 到 200 token）。合計約 300 到 500 token。
- 每次呼叫的輸出：上限 400 token，一則提示通常 60 到 150 token。
- 每則符合條件的提問呼叫 1 次。假設一天 60 則符合條件的提問，就是 60 次，大約 3 萬到 4.5 萬 haiku token。
- 主對話的 context 不變：提示和指令結果都不送進主對話的請求。`/eng …` 這一行本身會不會被記進對話，沒有實測。
- 對主對話快取的影響沒有實測；小模型呼叫不帶對話歷史，推測不影響。
- 實際用量看 `/eng stats` 的 `model calls`，或 Claude Code 的 `/cost`。

## 安裝與試用

從 marketplace 安裝（見根目錄 README）：

```bash
claude plugin marketplace add mangow314/mango-mods
claude plugin install eng-coach@mango-mods
```

開發時在這個 repo 的根目錄直接載入：

```bash
claude --plugin-dir ./eng-coach
```

打一則 6 個漢字以上的中文問題，等 Claude 回完，提示框上方就會出現 `EN` 那則提示。不想要了就打 `/eng off`。

試完打 `/eng stats`：`failed` 大於 0 表示小模型呼叫失敗或回覆讀不懂，提示不會出現。

## 已知限制

- 英文句子沒問題時也已經呼叫過模型，用量照算，只是不顯示。
- `!` 開頭的 shell 指令會不會送到這個 mod 的 hook，官方文件沒寫；mod 自己也會略過 `!` 開頭的文字。
- 判斷模式只看字元：中英混雜、英文字母多於漢字兩倍的提問會被略過。
- 兩個 session 在同一天幾乎同時開啟時，可能各提醒一次。

## 開發

```bash
claude plugin validate eng-coach
claude plugin test eng-coach
```

型別檢查要 `.claude-plugin/types/`，要先互動式 `claude --plugin-dir ./eng-coach` 開一次才會產生。
