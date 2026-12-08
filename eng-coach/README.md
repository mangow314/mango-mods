# eng-coach

A mod for picking up English while you work in Claude Code. After each question you type, a small frame appears above the prompt: for a question you asked in Chinese, how to ask it in English; for a question you asked in English, the sentence rewritten. Each comes with one point and one reason. Star the ones worth keeping (`☆`) and practise recalling them on a spaced schedule. The main conversation never sees these hints, and its replies keep their language and format.

> 中文說明：[README.zh-TW.md](README.zh-TW.md)

## Two modes

Chinese prompt (`zh` mode):

```
you:  這個 hook 為什麼在 -p 模式下不會觸發？
hint:
+----------------------------------------------------------+
| > [EN] Why doesn't this hook fire in -p mode?      ☆ ×   |
+----------------------------------------------------------+
```

English prompt (`en` mode):

```
you:  How to make the test not flaky when it depend on network?
hint:
+---------------------------------------------------------------------------------+
| > [FIX] How can I make this test less flaky when it depends on the network?  ☆ × |
+---------------------------------------------------------------------------------+
```

- A blue rounded frame, an inverse blue `EN` / `FIX` label and a bold sentence; the colors follow your Claude Code theme.
- `▸` opens three more lines in the frame: the point, the reason (both in Traditional Chinese), and `[CEFR scale]  eng-coach v<version>`. Press it again to close them.
- The CEFR scale is one of `Grammatical accuracy`, `Vocabulary range` and `Propositional precision`. The target level is B2 to C1.
- An English prompt that is already correct and natural gets no hint.
- `☆` stars the hint (it turns `★`); press it again to unstar.
- `×` dismisses the hint; your next prompt clears it too. `/eng last` brings it back.
- To use the keyboard, focus the frame with `Ctrl+X` then `Tab`.

## When it shows

- Only prompts you typed (at the terminal or over Remote Control). Notifications, other sessions' messages and scheduled prompts are left out.
- Every eligible prompt is sent for a hint.
- When you send two prompts in a row, only the later one's hint shows: the earlier one's reply never replaces it, even if it arrives last. It is still saved.
- A hint shows only in the session where you asked; your other open sessions do not draw it.
- Never while Claude is working: the hint waits until the turn ends.
- Never in `claude -p`, which has no screen.
- Skipped:
  - slash commands (`/…`) and `!` shell commands;
  - too short: fewer than 6 CJK characters, or fewer than 4 English words;
  - pasted code or logs: contains ```` ``` ````, more than 8 lines, more than 800 characters, or over 15% symbols (`{}()[];=<>$\|` and backticks);
  - mixed text with more than twice as many Latin letters as CJK characters.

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

Five items, one at a time above the prompt: starred hints that are due first (earliest due first), then, to make five, the least reviewed of the rest (oldest first on a tie). Each shows only your original prompt. Type your version in the field and press Enter, or press `Show without typing`; what you type is shown on screen only, never sent or saved. Then the suggested sentence appears, and you grade yourself with `y I had it` or `n Missed`, which also sets a starred item's next due date.

## Daily reminder

The first session with a screen you open each day shows one toast when starred hints are due, such as `eng-coach: 2 starred hints due for review today. /eng review`. Once a day at most, by this machine's local date; none on days with nothing due, none in `claude -p`, none while `/eng off`.

## Usage figures

`/eng stats` prints hints shown, hints expanded (each hint counts once, however often it is opened) and the rate, reviews done and items recalled, hints starred and due, times turned off, model calls and failures. They exist to decide whether the mod is worth keeping.

## Where your prompt goes

An eligible prompt is sent once more, to `haiku`, through Claude Code's `$.model.complete`: your session's own sign-in and account, counted in the same usage. No conversation history goes with it, only that prompt and a fixed set of rules. Nothing goes to any third party.

## What is stored, and how to delete it

Everything is in Claude Code's per-mod store (`$.store`), shared by sessions, in `~/.claude/plugins/store/`. Loaded with `--plugin-dir`, the file is `eng-coach_inline-<id>.json`; installed from a marketplace the name may differ, so look for the file starting `eng-coach_`. It holds the settings, the counters, the day of the last reminder, and the last 200 unstarred hints plus every starred one: time, mode, **your original prompt**, the suggestion, point, reason, CEFR scale, whether it was shown or expanded, how often it was reviewed, and for a starred one its step and next due date. Prompts written at work may hold company information; they stay on this machine, in that store. `/eng clear` deletes unstarred hints and their prompts; `/eng clear all` deletes starred ones too. Both keep the counters, which hold no prompt text.

## Extra usage

An estimate, not measured: each call sends about 300 to 500 input tokens (about 250 of rules, plus the prompt) and gets back at most 400, usually 60 to 150. One call per eligible prompt: at 60 eligible prompts a day, 60 calls and about 30K to 45K haiku tokens. Hints and command results go into no request of the main conversation; whether the `/eng …` line itself is recorded was not tested, nor was any effect on the main conversation's cache. `/eng stats` counts the calls; `/cost` shows the spend.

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

Ask a question of 6 or more CJK characters; when Claude has answered, the `EN` frame shows above the prompt. `/eng off` turns it off.

Then run `/eng stats`: `failed` above 0 means the model call failed or its reply could not be read, and no hint will show.

## Known limits

- A correct English prompt still costs a model call; it just shows nothing.
- Whether `!` shell input reaches a mod's hook is not documented; the mod skips text starting with `!` either way.
- Two sessions opened at almost the same moment on a new day may each show the reminder.

## Develop

```bash
claude plugin validate eng-coach
claude plugin test eng-coach
```

Type-checking needs `.claude-plugin/types/`, which appears after one interactive `claude --plugin-dir ./eng-coach`.
