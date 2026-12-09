# eng-coach

A mod for picking up English while you work in Claude Code. After each question you type, a hint appears above the prompt, marked by a blue line on its left: for a question you asked in Chinese, how to ask it in English; for a question you asked in English, the sentence rewritten. Each comes with one point and one reason. Star the ones worth keeping (`☆`) and practise recalling them on a spaced schedule. The main conversation never sees these hints, and its replies keep their language and format.

> 中文說明：[README.zh-TW.md](README.zh-TW.md)

![eng-coach loop: you send a question, a separate haiku call gets only that question, the hint shows above the prompt while Claude is still answering, a star schedules spaced review after 1, 3, 7 and 14 days, and /eng review asks for it again](../docs/assets/eng-coach-loop.svg)

## Two modes

Chinese prompt (`zh` mode):

```
you:  這個 hook 為什麼在 -p 模式下不會觸發？
hint:
▌ > [EN] Why doesn't this hook fire in -p mode?      ☆ ×
```

English prompt (`en` mode):

```
you:  How to make the test not flaky when it depend on network?
hint:
▌ > [FIX] How can I make this test less flaky when it  ☆ ×
▌         depends on the network?
```

An English prompt that needs no change (a green line, an inverse green `OK`):

```
you:  Could you review my pull request when you have time?
hint:
▌ [OK] 這句不用改                                     ×
```

When the model times out or its reply cannot be read (a grey line, grey text):

```
▌ eng-coach：這則沒有檢查到（模型逾時或回覆讀不懂）   ×
```

- A blue line down the left side, as tall as the hint, and no frame around it, so it does not look like prismantis's rounded boxes; an inverse blue `EN` / `FIX` label and a bold sentence. The colors follow your Claude Code theme.
- The sentence always shows in full and wraps when it is long; `☆` and `×` stay at the right of the first line. Recall practice shows its question the same way.
- `▸` opens three more lines: the point, the reason (both in Traditional Chinese), and `[CEFR scale]  eng-coach v<version>`. Press it again to close them.
- The CEFR scale is one of `Grammatical accuracy`, `Vocabulary range` and `Propositional precision`. The target level is B2 to C1.
- An English prompt that is already correct and natural gets one line, `OK 這句不用改` ("no change needed"). It has no `▸` or `☆`, is not saved, and `/eng last` does not bring it back.
- When the model times out or its reply cannot be read, a grey line says this prompt was not checked.
- `×` closes the `OK` line and the grey line; your next prompt clears them too.
- `☆` stars the hint (it turns `★`); press it again to unstar.
- `×` dismisses the hint; your next prompt clears it too. `/eng last` brings it back.
- To use the keyboard, focus the hint with `Ctrl+X` then `Tab`.

## When it shows

- Only prompts you typed (at the terminal or over Remote Control). Notifications, other sessions' messages and scheduled prompts are left out.
- Every eligible prompt is sent for a hint.
- When you send two prompts in a row, only the later one's hint shows: the earlier one's reply never replaces it, even if it arrives last. It is still saved.
- A hint shows only in the session where you asked; your other open sessions do not draw it.
- As soon as the model's result is back (usually within seconds), above the prompt, without waiting for Claude's reply; it stays after Claude stops, until your next prompt or `×` clears it. Recall practice shows while Claude works too.
- Whether `▸`, `☆`, `×` and recall practice's field and buttons can be used while Claude works is not tested; if they cannot, use them once Claude stops.
- Never while a survey holds the band.
- Never in `claude -p`, which has no screen.
- Skipped:
  - slash commands (`/…`) and `!` shell commands;
  - too short: fewer than 6 CJK characters, or fewer than 4 English words;
  - pasted code or logs: contains ```` ``` ````, more than 8 lines, more than 800 characters, or over 15% symbols (`{}()[];=<>$\|` and backticks);
  - mixed text that fits neither mode, below.
- A skipped prompt shows nothing. So an empty line above the prompt means one of three things: the prompt was skipped, you have not sent an eligible prompt yet, or the model's result is not back yet. A checked prompt leaves a line once its result is back: a hint, `OK`, or the grey not-checked line. The exceptions: you sent another prompt before the result came back (only the later one's result shows), or you closed the line with `×`.

## Mixed Chinese and English

Checked in this order; the first that fits wins:

1. An English-led sentence is an English prompt when all four hold. This lets an English sentence quote a little Chinese (text on a screen, a name).
   - at most 12 CJK characters;
   - its first letter, skipping punctuation and quotes, is Latin;
   - at least 4 plain English words: all letters, only the first one may be a capital; paths, file names, `snake_case`, `camelCase` and all-caps abbreviations do not count;
   - at least 2 of them are English function words, such as `the`, `is`, `does`, `I`, `to`, `when`, `why`.
2. At least 6 CJK characters, and twice the CJK count is at least the number of Latin letters: a Chinese prompt.
3. No CJK and at least 4 English words: an English prompt.
4. Anything else is skipped: a sentence that starts in Chinese, such as `請問 how do I …`, Chinese with a long path and identifiers, or a command followed by Chinese, such as `kubectl rollout restart deployment 之後還是舊版`, is never sent as English.
- Chinese words in an English prompt are kept as written: not translated, not counted as mistakes.

## Commands

Command results show as a toast and go to no model request.

| Command | What it does |
|---|---|
| `/eng` | version, state and usage |
| `/eng on`, `/eng off` | turn it on or off; a switch from on to off is counted |
| `/eng mode zh`, `/eng mode en`, `/eng mode both` | which modes run (default both) |
| `/eng review` | recall practice, below |
| `/eng last` | bring the latest hint back above this session's prompt |
| `/eng stats` | the usage figures |
| `/eng clear` | delete the saved hints and prompts, keeping starred ones and the counters |
| `/eng clear all` | delete starred ones too; the counters stay |

## Stars and spaced review

- A starred hint is due one day after you star it.
- In recall practice, `y I had it` moves it one step on: due in 1, 3, 7, then 14 days, and every 14 days after that. `n Missed` sets it back to 1 day. You grade yourself.
- Unstarred hints get no schedule, but recall practice may still pick them to fill up a round.

## Recall practice (`/eng review`)

Five items, one at a time above the prompt: starred hints that are due first (earliest due first), then, to make five, the least reviewed of the rest (oldest first on a tie). Each shows only your original prompt. Type your version in the field and press Enter, or press `Show without typing`; what you type is shown on screen only, never sent or saved. Then the suggested sentence appears with its point and reason, and you grade yourself with `y I had it` or `n Missed`, which also sets a starred item's next due date.

When you typed something, one more `haiku` call compares your sentence with the suggested one and says in one or two lines of Traditional Chinese where they differ (grammar, word choice, a shift in meaning), or that yours is fine. `Show without typing` makes no call. You do not wait for it: the answer, point and reason show at once with `比對中…` ("comparing") under them, replaced by `比對：…` when the reply comes; a timeout or unreadable reply shows a grey line, and `y` and `n` work all along. The comparison never grades you or changes the schedule, is not saved, and a late reply never shows on another item or after the round ends.

## Daily reminder

The first session with a screen you open each day shows one toast when starred hints are due, such as `eng-coach: 2 starred hints due for review today. /eng review`. Once a day at most, by this machine's local date; none on days with nothing due, none in `claude -p`, none while `/eng off`.

## Usage figures

`/eng stats` prints hints shown (counted once each, when actually drawn, while Claude works too), hints expanded (each hint counts once, however often it is opened) and the rate, reviews done and items recalled, hints starred and due, times turned off, model calls (recall comparisons included) and failures, and `no change needed`: English prompts the model found correct. They exist to decide whether the mod is worth keeping.

## Where your prompt goes

An eligible prompt is sent once more, to `haiku` (in recall practice, when you typed, the original prompt, the suggestion and your sentence are sent too), through Claude Code's `$.model.complete`: your session's own sign-in and account, counted in the same usage. No conversation history goes with it, only that prompt and a fixed set of rules. Nothing goes to any third party.

## What is stored, and how to delete it

Everything is in Claude Code's per-mod store (`$.store`), shared by sessions, in `~/.claude/plugins/store/`. Loaded with `--plugin-dir`, the file is `eng-coach_inline-<id>.json`; installed from a marketplace the name may differ, so look for the file starting `eng-coach_`. It holds the settings, the counters, the day of the last reminder, and the last 200 unstarred hints plus every starred one: time, mode, **your original prompt**, the suggestion, point, reason, CEFR scale, whether it was shown or expanded, how often it was reviewed, and for a starred one its step and next due date. Prompts written at work may hold company information; they stay on this machine, in that store. `/eng clear` deletes unstarred hints and their prompts; `/eng clear all` deletes starred ones too. Both keep the counters, which hold no prompt text.

## Extra usage

An estimate, not measured: each call sends about 300 to 500 input tokens (about 250 of rules, plus the prompt) and gets back at most 400, usually 60 to 150. One call per eligible prompt: at 60 eligible prompts a day, 60 calls and about 30K to 45K haiku tokens. A recall round adds at most 5 calls, one per item you type an answer for. Hints and command results go into no request of the main conversation; whether the `/eng …` line itself is recorded was not tested, nor was any effect on the main conversation's cache. `/eng stats` counts the calls; `/cost` shows the spend.

## Install and try it

From the marketplace (see the root README):

```bash
claude plugin marketplace add mangow314/mango-mods
claude plugin install eng-coach@mango-mods
```

While developing, from the repository root:

```bash
claude --plugin-dir ./eng-coach
```

Ask a question of 6 or more CJK characters; within seconds the `EN` hint shows above the prompt, without waiting for Claude's reply. `/eng off` turns it off.

Then run `/eng stats`: `failed` above 0 means the model call failed or its reply could not be read; those prompts show the grey not-checked line.

## Known limits

- A correct English prompt still costs a model call; it shows only the `OK` line.
- Mode is decided from characters alone. A sentence that starts in Chinese and goes on in English is skipped, and so is one that opens with quoted Chinese, such as `"重新整理" button …`. The other way round, a sentence that starts in English with two function words and goes on in Chinese counts as English, such as `How do I make the 設定頁 …`.
- Whether `!` shell input reaches a mod's hook is not documented; the mod skips text starting with `!` either way.
- Two sessions opened at almost the same moment on a new day may each show the reminder.

## Develop

```bash
claude plugin validate eng-coach
claude plugin test eng-coach
```

Type-checking needs `.claude-plugin/types/`, which appears after one interactive `claude --plugin-dir ./eng-coach`.
