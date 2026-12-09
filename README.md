# mango-mods

**A Claude Code mod for picking up English while you work.**

eng-coach turns the questions you type into English practice. After each
question, a hint shows above the prompt, marked by a blue line on its left:
for a question you asked in Chinese, how to ask it in English; for one you
asked in English, the sentence rewritten. Each comes with one point and one
reason. Star the ones worth keeping (`☆`) and practise recalling them on a spaced
schedule. The main conversation never sees these hints.

| Plugin | What it does |
| --- | --- |
| [eng-coach](eng-coach/README.md) | After each question you type, a line above the prompt: how to say your Chinese question in English, or your English question rewritten, with one point and one reason. A separate `haiku` call writes it; the main conversation never sees it. Star the ones worth keeping for spaced review (`/eng review`) |

A mod is a Claude Code plugin written as JS/TS function hooks: it can draw a
band above the prompt, open a pane beside the conversation, and react to
session events. This repo is a plugin marketplace; the layout follows the
official
[claude-code-playground/claude-code/mods](https://github.com/anthropics/claude-code-playground/tree/main/claude-code/mods):
one directory per plugin.

> 繁體中文版：[README.zh-TW.md](README.zh-TW.md); eng-coach's README also has
> a `README.zh-TW.md`. The hint's sentence is English; its point and reason,
> and the `OK` and not-checked lines, are in Traditional Chinese. Commands and
> button labels are English.

## eng-coach

![eng-coach loop: you send a question, a separate haiku call gets only that question, the hint shows above the prompt while Claude is still answering, a star schedules spaced review after 1, 3, 7 and 14 days, and /eng review asks for it again](docs/assets/eng-coach-loop.svg)

```
you:  這個 hook 為什麼在 -p 模式下不會觸發？
▌ > [EN] Why doesn't this hook fire in -p mode?      ☆ ×

you:  How to make the test not flaky when it depend on network?
▌ > [FIX] How can I make this test less flaky when it  ☆ ×
▌         depends on the network?

you:  Could you review my pull request when you have time?
▌ [OK] 這句不用改                                     ×

▌ eng-coach：這則沒有檢查到（模型逾時或回覆讀不懂）   ×
```

- A blue line down the left side and no frame around the hint; an inverse
  `EN` (Chinese question) or `FIX` (English question) label and the sentence
  in bold.
- An English question that needs no change gets one green `OK` line. When the
  model times out or its reply cannot be read, a grey line says the question
  was not checked.
- The hint shows as soon as the model's result is back (usually within
  seconds), without waiting for Claude's reply, and stays after Claude stops
  until your next question or `×` clears it. Whether its buttons can be used
  while Claude is still answering is not tested.
- Checked: questions you typed, of 6 or more CJK characters or 4 or more
  English words. Skipped: slash commands, `!` shell commands, pasted code or
  logs, and mixed text that fits neither mode (the rules are in the plugin
  README). Never in `claude -p`.
- `▸` opens the point and the reason, `☆` stars the hint, `×` dismisses it,
  and `/eng last` brings it back. `Ctrl+X` then `Tab` focuses it for the
  keyboard.
- A starred hint is due one day after you star it. In `/eng review` (five
  items a round) you see your original question, type your version, and grade
  yourself: `y I had it` moves it to 3, 7, then 14 days; `n Missed` sets it
  back to 1 day. Once a day a toast says when starred hints are due.

Details: [eng-coach/README.md](eng-coach/README.md). The animation is a
hand-drawn concept, not a screen recording; how it is made is in
[docs/demo/](docs/demo/).

## Requirements

- Claude Code: the automated tests (`claude plugin test eng-coach`) pass on
  2.1.340. Other versions are not tested.
- eng-coach runs no shell commands: `claude plugin validate --json eng-coach`
  lists no `process.run` among its calls.

## Install

```bash
claude plugin marketplace add mangow314/mango-mods
claude plugin install eng-coach@mango-mods
```

Settings are commands: `/eng on`, `/eng off`, and `/eng mode zh`, `en` or
`both`; `/eng` shows the state and usage.

## Cost and privacy

- Each eligible question is sent once more, to `haiku`, with no conversation
  history: only that question and a fixed set of rules. In recall practice,
  each item you type an answer for adds one more call, at most 5 a round.
- An estimate, not measured: about 300 to 500 input tokens a call, at most 400
  back. `/eng stats` counts the calls; `/cost` shows the spend.
- The calls go through Claude Code's `$.model.complete`, on your own session's
  sign-in and account. Nothing goes to any third party.
- Hints and your original questions are kept only on this machine, in Claude
  Code's per-mod store under `~/.claude/plugins/store/` (the file starting
  `eng-coach_`). `/eng clear` deletes unstarred ones; `/eng clear all` deletes
  starred ones too. The counters, which hold no question text, stay.

## Uninstall

```bash
claude plugin uninstall eng-coach@mango-mods
claude plugin marketplace remove mango-mods
```

`claude plugin disable eng-coach@mango-mods` turns it off without removing
it. Run `/eng clear all` first to delete the saved hints and questions;
whether uninstalling removes the store file is not tested.

## Feedback

A personal project I use every day. Bug reports, "this confused me", and
ideas are all welcome in
[GitHub Issues](https://github.com/mangow314/mango-mods/issues). Most useful:
your Claude Code version, a screenshot, and what you expected instead.

## Development

- Load the directory while developing, not the installed copy (installed
  plugins are cached by version):
  `git clone https://github.com/mangow314/mango-mods`, then
  `claude --plugin-dir ./mango-mods/eng-coach`.
- Checks, from the repository root: `claude plugin validate eng-coach`,
  `claude plugin test eng-coach`. Type-checking needs
  `eng-coach/.claude-plugin/types/` (not tracked), which appears after one
  interactive `claude --plugin-dir ./eng-coach`.
- Release: bump `version` in `eng-coach/.claude-plugin/plugin.json`, commit
  and push, run `claude plugin marketplace update mango-mods`, then update the
  installed plugin.
- Before installing any mod, read the hooks and calls that
  `claude plugin validate --json` lists.
- Retired plugins: repo-ledger, your-turn and away-receipt are kept only at
  the git tag `archive/mods-before-cleanup`; sitrep and ctx-relay are no
  longer maintained, but their directories are still in this repo (and at
  that tag) and the marketplace still lists them.

## License

[MIT](LICENSE), covering every plugin in this repo.
