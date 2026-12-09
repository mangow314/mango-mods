import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

import { barRows, dueOf, modeOf, nextStar, parseFeedback, parseHint, trim } from '../hooks/register'
import type { Entry } from '../hooks/register'

type Clock = ReturnType<typeof mock.clock>
type World = {
  asks: { model: string; prompt: string; system: string }[]
  reply: string | { fail: string } | 'throw'
  replies: (string | { fail: string } | 'throw')[]
  delays: number[]
  toasts: string[]
  surfaces: 'terminal'[]
  store: Map<string, unknown>
  manifest: string
  drop: boolean
}

const DAY = 86_400_000
const ZH_HINT = JSON.stringify({ skip: false, text: 'Why does this hook not fire in print mode?', point: '「觸發」常說 fire', why: 'fire 不需要受詞。', cefr: 'vocabulary' })
const EN_HINT = JSON.stringify({ skip: false, text: 'How can I make this test less flaky when it depends on the network?', point: 'it depends', why: '第三人稱單數動詞加 s。', cefr: 'grammar' })
const ZH_Q = '這個設定為什麼在測試環境下不會生效？'
const EN_Q = 'How to make the test not flaky when it depend on network?'
const OK_REPLY = JSON.stringify({ skip: true })
const OK_TEXT = '這句不用改'
const MISS_TEXT = 'eng-coach：這則沒有檢查到（模型逾時或回覆讀不懂）'
const FEEDBACK = (text: string) => JSON.stringify({ feedback: text })
const LONG = `Could you explain ${'why this sample sentence keeps going '.repeat(8)}until the very end?`
const LONG_ZH = `請說明${'這個示範句子為什麼一直延伸'.repeat(14)}到最後？`

function hintOf(text: string) {
  return JSON.stringify({ skip: false, text, point: 'p', why: 'w', cefr: 'grammar' })
}

function seed(id: string, at: number, extra: Partial<Entry> = {}): Entry {
  return { id, at, mode: 'zh', source: `問題 ${id} 的示範句子`, text: `Sample ${id}`, point: 'p', why: 'w', cefr: 'grammar', isShown: true, isExpanded: false, reviews: 0, ...extra }
}

function world(on: On, clock: Clock, entries?: Record<string, unknown>): World {
  const w: World = { asks: [], reply: ZH_HINT, replies: [], delays: [], toasts: [], surfaces: ['terminal'], store: new Map(Object.entries(entries ?? {})), manifest: JSON.stringify({ version: '9.9.9' }), drop: false }
  const copy = (v: unknown) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)))
  on('store.get', (_$, e) => ({ value: copy(w.store.get(e.key)) }))
  on('store.set', (_$, e) => {
    w.store.set(e.key, copy(e.value))
    return { value: undefined }
  })
  on('store.delete', (_$, e) => {
    w.store.delete(e.key)
    return { value: undefined }
  })
  on('session.surfaces', () => ({ value: w.surfaces }))
  on('session.start', (_$, e) => ({ cwd: e.cwd }))
  on('command.register', () => ({ value: { command: 'eng' } }))
  on('fs.read', () => ({ value: w.manifest }))
  on('prompt.submit', (_$, e) => (w.drop ? { drop: 'dropped by another plugin' } : { text: e.text }))
  on('ui.toast', (_$, e) => {
    w.toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.log', () => ({ value: undefined }))
  on('model.complete', async (_$, e) => {
    w.asks.push({ model: e.model, prompt: typeof e.prompt === 'string' ? e.prompt : JSON.stringify(e.prompt), system: String(e.system ?? '') })
    const usage = { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
    const reply = w.replies.shift() ?? w.reply
    const delay = w.delays.shift() ?? 0
    if (delay > 0) await clock.sleep(delay)
    if (reply === 'throw') throw new Error('boom')
    return { value: typeof reply === 'string' ? { isAnswered: true as const, text: reply, usage } : { isAnswered: false as const, reason: 'empty-reply' as const, usage } }
  })
  return w
}

async function ask($: Engine, clock: Clock, text: string, kind: 'composer' | 'sdk' | 'task-notification' = 'composer') {
  const r = await $.prompt.submit({ text, wait: false, origin: { kind } })
  await clock.advance(0)
  await clock.settle()
  return r
}

async function eng($: Engine, clock: Clock, args: string) {
  const r = await $.command.run({ command: 'eng', args, origin: { kind: 'composer' }, presentation: { isFullscreen: false, columns: 160 } })
  await clock.settle()
  return r
}

async function start($: Engine, clock: Clock, surface: 'terminal' | null = 'terminal') {
  await $.session.start({ cwd: '/', surface, isInteractive: surface !== null })
  await clock.settle()
}

async function above($: Engine, isWorking = false, hasSurvey = false, bodyColumns = 160) {
  return $.ui.mount({
    plugin: 'eng-coach',
    surface: 'terminal',
    component: 'AbovePrompt',
    props: { hasSurvey, isWorking, isCollapsed: false, maxRows: 5, bodyColumns, scroll: { offset: 0, bodyRows: 5 }, view: {} },
  })
}

type Found = { type: string; props: Record<string, unknown>; children: unknown[] }

async function frameOf(ui: Awaited<ReturnType<typeof above>>) {
  const frame = (await ui.findAll({ type: 'Box', key: 'eng-frame' }))[0]
  const bar = (await ui.findAll({ type: 'Box', key: 'eng-bar' }))[0]
  const clip = bar?.children[0] as Found | undefined
  const line = clip?.children[0] as Found | undefined
  const glyphs = String(line?.children[0] ?? '').split('\n')
  const body = frame?.children[1] as Found | undefined
  return { frame: frame?.props ?? {}, bar: bar?.props ?? {}, clip: clip?.props ?? {}, line: line?.props ?? {}, body: body?.props ?? {}, glyphs }
}

async function texts(ui: Awaited<ReturnType<typeof above>>) {
  return (await ui.findAll({ type: 'Text' })).map(t => t.text).join(' ')
}

async function stats($: Engine, clock: Clock, w: World) {
  await eng($, clock, 'stats')
  return w.toasts.at(-1) ?? ''
}

function stored(w: World): Entry[] {
  const log = w.store.get('log')
  return Array.isArray(log) ? (log as Entry[]) : []
}

test('中文提問：band 出現英文說法，展開看到重點、原因和 CEFR 項目', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  const r = await ask($, clock, ZH_Q)
  expect(r.text).toBe(ZH_Q)
  expect(w.asks.map(a => a.model)).toEqual(['haiku'])
  expect(w.asks[0]?.prompt).toContain('mode: zh')
  const ui = await above($)
  expect(await texts(ui)).toContain('EN')
  expect(await texts(ui)).toContain('Why does this hook not fire in print mode?')
  await ui.press({ key: 'eng-toggle' })
  const open = await texts(await above($))
  expect(open).toContain('重點：「觸發」常說 fire')
  expect(open).toContain('原因：fire 不需要受詞。')
  expect(open).toContain('[Vocabulary range]')
})

test('樣式：左邊一條藍色直線，沒有整圈框；反白粗體標籤、粗體句子；英文提問標 FIX', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await ask($, clock, ZH_Q)
  const ui = await above($)
  const f = await frameOf(ui)
  expect(f.frame.borderStyle).toBeUndefined()
  expect(f.frame).toMatchObject({ flexDirection: 'row', alignItems: 'stretch' })
  expect(f.bar).toMatchObject({ flexShrink: 0, minWidth: 2 })
  expect(f.body).toMatchObject({ flexDirection: 'column', flexGrow: 1, flexShrink: 1 })
  expect(f.clip).toEqual({ height: 0, flexGrow: 1, overflow: 'hidden' })
  expect(f.line).toEqual({ color: 'suggestion' })
  expect(f.glyphs.every(g => g === '▌')).toBe(true)
  expect(f.glyphs).toHaveLength(barRows(['Why does this hook not fire in print mode?'], 160))
  const label = (await ui.findAll({ type: 'Text', text: ' EN ' }))[0]
  expect(label?.text).toBe(' EN ')
  expect(label?.props).toMatchObject({ color: 'suggestion', bold: true, inverse: true })
  expect((await ui.findAll({ type: 'Text', text: 'Why does this hook' }))[0]?.props.bold).toBe(true)
  expect((await ui.findAll({ type: 'Box' })).filter(b => b.props.marginRight === 1)).toHaveLength(1)
  await ui.press({ key: 'eng-toggle' })
  expect((await frameOf(await above($))).glyphs).toHaveLength(barRows(['Why does this hook not fire in print mode?', '「觸發」常說 fire', 'fire 不需要受詞。', ''], 160))
  w.reply = EN_HINT
  await ask($, clock, EN_Q)
  expect((await (await above($)).findAll({ type: 'Text', text: ' FIX ' }))[0]?.text).toBe(' FIX ')
})

test('直線的列數：依內容長度和寬度估得夠多，多出來的由外層裁掉', () => {
  expect(barRows(['x'.repeat(100)], 132)).toBe(5)
  expect(barRows(['x'.repeat(101)], 132)).toBe(6)
  expect(barRows(['x'.repeat(100), ''], 132)).toBe(6)
  expect(barRows(['x'], 10)).toBe(5)
})

test('長句完整顯示：整句都在、自動換行；收藏和關閉鍵留在第一行右側', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  w.reply = hintOf(LONG)
  await ask($, clock, ZH_Q)
  const ui = await above($, false, false, 60)
  const sentence = (await ui.findAll({ type: 'Text', text: LONG }))[0]
  expect(sentence?.text).toBe(LONG)
  expect(sentence?.props.wrap).toBe('wrap')
  const hint = (await ui.findAll({ type: 'Box', key: 'eng-hint' }))[0]
  const [, middle, right] = (hint?.children ?? []) as Found[]
  expect(middle?.props).toMatchObject({ flexGrow: 1, flexShrink: 1 })
  expect(right?.props.flexShrink).toBe(0)
  expect(JSON.stringify(right)).toContain('eng-star')
  expect(JSON.stringify(right)).toContain('eng-dismiss')
  expect((await frameOf(ui)).glyphs).toHaveLength(barRows([LONG], 60))
})

test('回想練習：同一條左線和反白標籤；題目長句完整顯示、自動換行', async ($, on) => {
  const clock = mock.clock(on)
  world(on, clock, { log: [seed('long', 1, { source: LONG_ZH })] })
  await eng($, clock, 'review')
  const ui = await above($, false, false, 60)
  const f = await frameOf(ui)
  expect(f.frame.borderStyle).toBeUndefined()
  expect(f.frame).toMatchObject({ flexDirection: 'row', alignItems: 'stretch' })
  expect(f.bar).toMatchObject({ flexShrink: 0, minWidth: 2 })
  expect(f.body).toMatchObject({ flexDirection: 'column', flexGrow: 1, flexShrink: 1 })
  expect(f.clip).toEqual({ height: 0, flexGrow: 1, overflow: 'hidden' })
  expect(f.line).toEqual({ color: 'suggestion' })
  expect(f.glyphs).toHaveLength(barRows([LONG_ZH, '', 'Sample long', 'p', 'w', ''], 60))
  expect((await ui.findAll({ type: 'Text', text: 'Review 1/1' }))[0]?.props).toMatchObject({ inverse: true, bold: true })
  const question = (await ui.findAll({ type: 'Text', text: LONG_ZH }))[0]
  expect(question?.text).toBe(LONG_ZH)
  expect(question?.props).toMatchObject({ wrap: 'wrap', bold: true })
  const row = (await ui.findAll({ type: 'Box', key: 'eng-review' }))[0]
  const [, middle, right] = (row?.children ?? []) as Found[]
  expect(middle?.props).toMatchObject({ flexGrow: 1, flexShrink: 1 })
  expect(right?.props.flexShrink).toBe(0)
  await ui.press({ key: 'eng-show' })
  expect((await (await above($)).findAll({ type: 'Text', text: '→ Sample long' }))[0]?.props.bold).toBe(true)
})

test('頻率：中英文每一則符合條件的提問都送給模型', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  for (let i = 0; i < 3; i++) await ask($, clock, ZH_Q)
  w.reply = EN_HINT
  for (let i = 0; i < 3; i++) await ask($, clock, EN_Q)
  expect(w.asks).toHaveLength(6)
  expect(w.store.has('count')).toBe(false)
})

test('英文提問：band 出現改過的句子；句子沒問題時換成 OK 確認行', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  w.reply = EN_HINT
  await ask($, clock, EN_Q)
  expect(w.asks[0]?.prompt).toContain('mode: en')
  expect(await texts(await above($))).toContain('How can I make this test less flaky when it depends on the network?')
  w.reply = OK_REPLY
  await ask($, clock, 'Could you review my pull request when you have time?')
  expect(w.asks).toHaveLength(2)
  const shown = await texts(await above($))
  expect(shown).not.toContain('less flaky')
  expect(shown).not.toContain('FIX')
  expect(shown).toContain(OK_TEXT)
})

test('OK 確認行：綠色左線和反白 OK 標籤，和藍色修正提示分得開；沒有展開鍵和收藏鍵', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  w.reply = OK_REPLY
  await ask($, clock, EN_Q)
  const ui = await above($, false, false, 60)
  const f = await frameOf(ui)
  expect(f.frame).toMatchObject({ flexDirection: 'row', alignItems: 'stretch' })
  expect(f.bar).toMatchObject({ flexShrink: 0, minWidth: 2 })
  expect(f.clip).toEqual({ height: 0, flexGrow: 1, overflow: 'hidden' })
  expect(f.line).toEqual({ color: 'success' })
  expect(f.glyphs.every(g => g === '▌')).toBe(true)
  expect(f.glyphs).toHaveLength(barRows([OK_TEXT], 60))
  expect(f.body).toMatchObject({ flexGrow: 1, flexShrink: 1 })
  expect((await ui.findAll({ type: 'Text', text: ' OK ' }))[0]?.props).toMatchObject({ color: 'success', bold: true, inverse: true })
  const message = (await ui.findAll({ type: 'Text', text: OK_TEXT }))[0]
  expect(message?.props).toMatchObject({ color: 'inactive', wrap: 'wrap' })
  expect(await ui.findAll({ type: 'Button', key: 'eng-toggle' })).toEqual([])
  expect(await ui.findAll({ type: 'Button', key: 'eng-star' })).toEqual([])
  await ui.press({ key: 'eng-dismiss' })
  expect(await texts(await above($))).not.toContain(OK_TEXT)
})

test('OK 確認行不存進紀錄；/eng stats 多算一則不用改', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  w.reply = OK_REPLY
  await ask($, clock, EN_Q)
  await ask($, clock, EN_Q)
  await above($)
  expect(w.store.has('log')).toBe(false)
  const line = await stats($, clock, w)
  expect(line).toContain('no change needed 2')
  expect(line).toContain('shown 0')
  expect(line).toContain('failed 0')
})

test('確認行和沒檢查到的那行：下一則提問送出就清掉，/eng off、clear、last 也清掉', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  w.reply = OK_REPLY
  await ask($, clock, EN_Q)
  expect(await texts(await above($))).toContain(OK_TEXT)
  await ask($, clock, '繼續')
  expect(w.asks).toHaveLength(1)
  expect(await (await above($)).findAll({ type: 'Box', key: 'eng-frame' })).toEqual([])
  w.reply = 'not json'
  await ask($, clock, EN_Q)
  expect(await texts(await above($))).toContain(MISS_TEXT)
  await ask($, clock, 'ok go on')
  expect(await texts(await above($))).not.toContain(MISS_TEXT)
  await ask($, clock, EN_Q)
  await eng($, clock, 'off')
  expect(await texts(await above($))).not.toContain(MISS_TEXT)
  await eng($, clock, 'on')
  await ask($, clock, EN_Q)
  await eng($, clock, 'clear')
  expect(await texts(await above($))).not.toContain(MISS_TEXT)
  w.replies = [hintOf('Saved earlier')]
  await ask($, clock, EN_Q)
  w.reply = OK_REPLY
  await ask($, clock, EN_Q)
  await eng($, clock, 'last')
  const back = await texts(await above($))
  expect(back).toContain('Saved earlier')
  expect(back).not.toContain(OK_TEXT)
  await (await above($)).press({ key: 'eng-dismiss' })
  expect(await texts(await above($))).not.toContain(OK_TEXT)
})

test('晚回來的舊回覆不蓋掉新的：舊的不用改、舊的失敗都不蓋掉新提示；舊提示也不蓋掉新的確認行', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  w.replies = [OK_REPLY, hintOf('Newer hint')]
  w.delays = [5000, 1000]
  await ask($, clock, EN_Q)
  await ask($, clock, EN_Q)
  await clock.advance(6000)
  let shown = await texts(await above($))
  expect(shown).toContain('Newer hint')
  expect(shown).not.toContain(OK_TEXT)
  await (await above($)).press({ key: 'eng-dismiss' })
  expect(await texts(await above($))).not.toContain(OK_TEXT)
  w.replies = ['not json', hintOf('Newest hint')]
  w.delays = [5000, 1000]
  await ask($, clock, EN_Q)
  await ask($, clock, EN_Q)
  await clock.advance(6000)
  shown = await texts(await above($))
  expect(shown).toContain('Newest hint')
  expect(shown).not.toContain(MISS_TEXT)
  await (await above($)).press({ key: 'eng-dismiss' })
  expect(await texts(await above($))).not.toContain(MISS_TEXT)
  w.replies = [hintOf('Late hint'), OK_REPLY]
  w.delays = [5000, 1000]
  await ask($, clock, EN_Q)
  await ask($, clock, EN_Q)
  await clock.advance(6000)
  shown = await texts(await above($))
  expect(shown).toContain(OK_TEXT)
  expect(shown).not.toContain('Late hint')
  expect(await stats($, clock, w)).toContain('failed 1 · no change needed 2')
})

test('英文提問裡的中文詞：規則要求照原樣保留、不翻譯、不當成錯誤', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await ask($, clock, 'The settings page still shows "儲存設定失敗" after I restart the app.')
  expect(w.asks[0]?.prompt).toContain('mode: en')
  expect(w.asks[0]?.system).toContain('Chinese words inside an English question are quoted screen text or names: keep them exactly as written, do not translate them, and do not treat them as errors.')
})

test('先送的提問比較晚回來：不蓋掉後送那則的提示', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  w.replies = [hintOf('First, late'), hintOf('Second, early')]
  w.delays = [5000, 1000]
  await ask($, clock, ZH_Q)
  await ask($, clock, '另一個問題為什麼這個測試會失敗呢？')
  await clock.advance(1000)
  expect(await texts(await above($))).toContain('Second, early')
  await clock.advance(5000)
  const shown = await texts(await above($))
  expect(shown).toContain('Second, early')
  expect(shown).not.toContain('First, late')
  expect((stored(w)).map(x => x.text).sort()).toEqual(['First, late', 'Second, early'])
})

test('claude -p（沒有畫面）和不是你打的訊息都不觸發', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await ask($, clock, ZH_Q, 'task-notification')
  w.surfaces = []
  await ask($, clock, ZH_Q)
  expect(w.asks).toEqual([])
})

test('略過：斜線指令、! 指令、太短、程式碼區塊、多行 log、符號太多', () => {
  expect(modeOf('/eng review')).toBeNull()
  expect(modeOf('!git status')).toBeNull()
  expect(modeOf('繼續')).toBeNull()
  expect(modeOf('ok go on')).toBeNull()
  expect(modeOf('看一下這段\n```\nconst a = 1\n```')).toBeNull()
  expect(modeOf(Array.from({ length: 10 }, (_, i) => `line ${i} error at foo`).join('\n'))).toBeNull()
  expect(modeOf('if (a) { b(); } else { c[0] = $d; }')).toBeNull()
  expect(modeOf(ZH_Q)).toBe('zh')
  expect(modeOf('這個 hook 為什麼在 -p 模式下不會觸發')).toBe('zh')
  expect(modeOf(EN_Q)).toBe('en')
  expect(modeOf('/review the diff for this branch please')).toBeNull()
  expect(modeOf('!npm run build for the last five commits')).toBeNull()
  expect(modeOf('幫我看一下這段程式碼為什麼不會動，我已經試過重新安裝套件也沒有用，請告訴我原因\n```\nok\n```')).toBeNull()
  expect(modeOf('為什麼'.repeat(270))).toBeNull()
  expect(modeOf('這個設定檔為什麼 the configuration file is not loaded when running tests')).toBeNull()
  expect(modeOf('請問 how do I fix this build error')).toBeNull()
})

test('英文句子引用 12 個以內的中文字算英文；中文句子夾路徑、識別字或指令不算英文', () => {
  expect(modeOf('The settings page still shows "儲存設定失敗" after I restart the app.')).toBe('en')
  expect(modeOf('When I click the button labeled "重新整理這個清單內容", nothing happens and the list stays empty.')).toBe('en')
  expect(modeOf('Does it say "儲存設定失敗" now?')).toBe('en')
  expect(modeOf('Why is the "重新整理這個清單內容" button gone?')).toBe('en')
  expect(modeOf('Please rename "儲存設定失敗" to the Save Button.')).toBe('en')
  expect(modeOf('Please rename "儲存設定失敗" to Save Button.')).toBeNull()
  expect(modeOf('Why does the dialog keep saying "現在無法連線請你稍後再試" every single time I open the settings page after waking the laptop?')).toBe('en')
  expect(modeOf('Why does the dialog keep saying "現在無法連線請你稍後再重試" every single time I open the settings page after waking the laptop?')).toBeNull()
  expect(modeOf('Is it "設定頁面"?')).toBeNull()
  expect(modeOf('Fix "重新整理這個清單內容" now please')).toBe('zh')
  expect(modeOf('請幫我看 /home/demo/projects/sample-app/.git/harness/board/plan.md 裡的 tickets 為什麼沒更新')).toBeNull()
  expect(modeOf('docs/guide/setup.md 跟 scripts/build-all.sh 跑完之後 output 資料夾還是空的')).toBeNull()
  expect(modeOf('Claude Code 的 statusline 在 tmux 裡顯示不出來')).toBeNull()
  expect(modeOf('It is fetchUserData in setUserName 為什麼沒被呼叫')).toBeNull()
  expect(modeOf('kubectl rollout restart deployment 之後還是舊版')).toBeNull()
  expect(modeOf('kubectl rollout restart the deployment 之後還是舊版')).toBeNull()
  expect(modeOf('docker compose up 之後 container 一直重啟')).toBeNull()
})

test('Claude 還在工作時三種提示都畫得出來，停下來後還在；有問卷佔著時不畫', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await ask($, clock, ZH_Q)
  expect(await texts(await above($, true))).toContain('Why does this hook not fire in print mode?')
  expect(await texts(await above($, true, true))).not.toContain('Why does this hook')
  expect(await texts(await above($))).toContain('Why does this hook not fire in print mode?')
  w.reply = OK_REPLY
  await ask($, clock, EN_Q)
  expect(await texts(await above($, true))).toContain(OK_TEXT)
  expect(await texts(await above($, false, true))).not.toContain(OK_TEXT)
  expect(await texts(await above($))).toContain(OK_TEXT)
  w.reply = 'not json'
  await ask($, clock, EN_Q)
  expect(await texts(await above($, true))).toContain(MISS_TEXT)
  expect(await texts(await above($, true, true))).not.toContain(MISS_TEXT)
  expect(await texts(await above($))).toContain(MISS_TEXT)
})

test('工作中模型回來時，已經掛著的提示列自己重畫：修正提示、OK、沒檢查到三種都會', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  w.delays = [2000]
  await ask($, clock, ZH_Q)
  const ui = await above($, true)
  expect(await texts(ui)).not.toContain('Why does this hook')
  await clock.advance(2000)
  await clock.settle()
  expect(await texts(ui)).toContain('Why does this hook not fire in print mode?')
  w.replies = [OK_REPLY]
  w.delays = [2000]
  await ask($, clock, EN_Q)
  const okUi = await above($, true)
  expect(await texts(okUi)).not.toContain(OK_TEXT)
  await clock.advance(2000)
  await clock.settle()
  expect(await texts(okUi)).toContain(OK_TEXT)
  w.replies = ['not json']
  w.delays = [2000]
  await ask($, clock, EN_Q)
  const missUi = await above($, true)
  expect(await texts(missUi)).not.toContain(MISS_TEXT)
  await clock.advance(2000)
  await clock.settle()
  expect(await texts(missUi)).toContain(MISS_TEXT)
})

test('工作中先畫出來的提示只算一次 shown；停下來再畫也不重算', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await ask($, clock, ZH_Q)
  await above($, true, true)
  expect(await stats($, clock, w)).toContain('shown 0')
  await above($, true)
  await above($, true)
  await above($)
  expect(await stats($, clock, w)).toContain('shown 1')
  expect(stored(w)[0]?.isShown).toBe(true)
})

test('回想練習在 Claude 工作中也畫；有問卷佔著時不畫', async ($, on) => {
  const clock = mock.clock(on)
  world(on, clock, { log: [seed('a', 1)] })
  await eng($, clock, 'review')
  expect(await texts(await above($, true))).toContain('Review 1/1')
  expect(await texts(await above($, true, true))).not.toContain('Review 1/1')
})

test('小模型呼叫失敗或回傳讀不懂：提問照常送出，顯示一行暗色的沒檢查到，失敗有計數', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  w.reply = 'throw'
  const r = await ask($, clock, ZH_Q)
  expect(r.text).toBe(ZH_Q)
  expect(await texts(await above($))).toContain(MISS_TEXT)
  w.reply = 'not json'
  await ask($, clock, ZH_Q)
  const ui = await above($, false, false, 60)
  expect(await texts(ui)).not.toContain('EN')
  expect((await ui.findAll({ type: 'Text', text: MISS_TEXT }))[0]?.props).toMatchObject({ color: 'inactive', wrap: 'wrap' })
  expect((await frameOf(ui)).line).toEqual({ color: 'inactive' })
  expect((await frameOf(ui)).glyphs).toHaveLength(barRows([MISS_TEXT], 60))
  expect(await ui.findAll({ type: 'Text', text: ' OK ' })).toEqual([])
  expect(await ui.findAll({ type: 'Button', key: 'eng-star' })).toEqual([])
  await ui.press({ key: 'eng-dismiss' })
  expect(await texts(await above($))).not.toContain(MISS_TEXT)
  expect(await stats($, clock, w)).toContain('failed 2')
})

test('四個數字：顯示、展開、review 與想起幾題、被關掉幾次', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await ask($, clock, ZH_Q)
  const ui = await above($)
  await above($)
  await ui.press({ key: 'eng-toggle' })
  await eng($, clock, 'review')
  const r1 = await above($)
  await r1.press({ key: 'eng-show' })
  await (await above($)).press({ key: 'eng-recalled' })
  await eng($, clock, 'off')
  const line = await stats($, clock, w)
  expect(line).toContain('shown 1')
  expect(line).toContain('expanded 1 (100%)')
  expect(line).toContain('reviews 1, recalled 1')
  expect(line).toContain('turned off 1')
})

test('展開次數：同一則收合再展開只算一次；/eng last 叫回來再展開也不重算', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await ask($, clock, ZH_Q)
  await (await above($)).press({ key: 'eng-toggle' })
  expect(await texts(await above($))).toContain('重點：')
  expect((await (await above($)).findAll({ type: 'Button', key: 'eng-toggle' }))[0]?.props.label).toBe('▾')
  await (await above($)).press({ key: 'eng-toggle' })
  expect(await texts(await above($))).not.toContain('重點：')
  expect((await (await above($)).findAll({ type: 'Button', key: 'eng-toggle' }))[0]?.props.label).toBe('▸')
  await (await above($)).press({ key: 'eng-toggle' })
  await eng($, clock, 'last')
  await (await above($)).press({ key: 'eng-toggle' })
  expect(await stats($, clock, w)).toContain('shown 1 · expanded 1 (100%)')
})

test('/eng review：英文提問問 Better?；沒打字就看答案時不顯示 you: 那行', async ($, on) => {
  const clock = mock.clock(on)
  world(on, clock, { log: [seed('e', 1, { mode: 'en', source: 'How to fix the build when it fail?' })] })
  await eng($, clock, 'review')
  expect(await texts(await above($))).toContain('Better?')
  await (await above($)).press({ key: 'eng-show' })
  const shown = await texts(await above($))
  expect(shown).toContain('→ Sample e')
  expect(shown).not.toContain('you:')
})

test('/eng review：先出題、打字作答後才顯示建議寫法', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await ask($, clock, ZH_Q)
  await eng($, clock, 'review')
  expect(w.toasts.at(-1)).toContain('review of 1')
  const q = await above($)
  const shown = await texts(q)
  expect(shown).toContain('Review 1/1')
  expect(shown).toContain(ZH_Q)
  expect(shown).not.toContain('Why does this hook')
  await q.input({ key: 'eng-try', text: 'Why is this hook not firing?' })
  const a = await texts(await above($))
  expect(a).toContain('you: Why is this hook not firing?')
  expect(a).toContain('→ Why does this hook not fire in print mode?')
  await (await above($)).press({ key: 'eng-missed' })
  expect(w.toasts.at(-1)).toContain('review done, 0/1 recalled')
})

test('回想練習翻開答案：多一行原因；沒打字就看答案時不叫模型、不顯示比對', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock, { log: [seed('a', 1, { why: '示範原因' })] })
  await eng($, clock, 'review')
  await (await above($)).press({ key: 'eng-show' })
  await clock.advance(0)
  await clock.settle()
  const ui = await above($)
  expect((await ui.findAll({ type: 'Text', text: '原因：示範原因' }))[0]?.props.color).toBe('inactive')
  expect(await texts(ui)).not.toContain('比對')
  expect(w.asks).toEqual([])
  expect(await stats($, clock, w)).toContain('model calls 0')
})

test('回想練習有打字：先顯示答案、重點、原因和比對中，比對回來再補上；送去的是原句、答案和你打的句子', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock, { log: [seed('a', 1, { source: '示範原句要怎麼說', text: 'How should I say it?', point: '示範重點', why: '示範原因' })] })
  w.replies = [FEEDBACK('「say」少了受詞 it。')]
  w.delays = [3000]
  await eng($, clock, 'review')
  await (await above($)).input({ key: 'eng-try', text: 'How should I say?' })
  await clock.advance(0)
  let ui = await above($, false, false, 60)
  let shown = await texts(ui)
  expect(shown).toContain('→ How should I say it?')
  expect(shown).toContain('示範重點')
  expect(shown).toContain('原因：示範原因')
  expect((await ui.findAll({ type: 'Text', text: '比對中…' }))[0]?.props).toMatchObject({ color: 'inactive', wrap: 'wrap' })
  expect(await ui.findAll({ type: 'Button', key: 'eng-recalled' })).toHaveLength(1)
  await clock.advance(3000)
  await clock.settle()
  ui = await above($, false, false, 60)
  const line = (await ui.findAll({ type: 'Text', text: '比對：「say」少了受詞 it。' }))[0]
  expect(line?.text).toBe('比對：「say」少了受詞 it。')
  expect(line?.props).toMatchObject({ color: 'suggestion', wrap: 'wrap' })
  expect((await frameOf(ui)).glyphs).toHaveLength(barRows(['示範原句要怎麼說', 'How should I say?', 'How should I say it?', '示範重點', '示範原因', '「say」少了受詞 it。'], 60))
  expect(w.asks).toHaveLength(1)
  expect(w.asks[0]?.model).toBe('haiku')
  expect(w.asks[0]?.system).toContain('recalled an English sentence')
  expect(w.asks[0]?.prompt).toBe('original question:\n示範原句要怎麼說\nsuggested:\nHow should I say it?\nlearner:\nHow should I say?')
})

test('回想練習比對逾時或讀不懂：顯示一行暗色訊息，y 和 n 照常可按；失敗算進 failures', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock, { log: [seed('a', 1), seed('b', 2)] })
  w.replies = [{ fail: 'timeout' }, 'not json']
  await eng($, clock, 'review')
  await (await above($)).input({ key: 'eng-try', text: 'My try at it' })
  await clock.advance(0)
  await clock.settle()
  let ui = await above($)
  const miss = (await ui.findAll({ type: 'Text', text: 'eng-coach：這次沒有比對到（模型逾時或回覆讀不懂）' }))[0]
  expect(miss?.text).toBe('eng-coach：這次沒有比對到（模型逾時或回覆讀不懂）')
  expect(miss?.props).toMatchObject({ color: 'inactive', wrap: 'wrap' })
  await ui.press({ key: 'eng-recalled' })
  await (await above($)).input({ key: 'eng-try', text: 'Another try at it' })
  await clock.advance(0)
  await clock.settle()
  ui = await above($)
  expect(await texts(ui)).toContain('這次沒有比對到')
  await ui.press({ key: 'eng-missed' })
  expect(w.toasts.at(-1)).toContain('review done, 1/2 recalled')
  const line = await stats($, clock, w)
  expect(line).toContain('model calls 2, failed 2')
})

test('回想練習：模型說可以也不自動算對，間隔照你按的 y 或 n；比對結果不存進紀錄', async ($, on) => {
  const clock = mock.clock(on, { now: 10 * DAY })
  const w = world(on, clock, { log: [seed('s', 1, { star: { step: 2, due: 9 * DAY } })] })
  w.replies = [FEEDBACK('這樣說可以。')]
  await eng($, clock, 'review')
  await (await above($)).input({ key: 'eng-try', text: 'Sample s' })
  await clock.advance(0)
  await clock.settle()
  expect(await texts(await above($))).toContain('比對：這樣說可以。')
  expect(stored(w)[0]?.star).toEqual({ step: 2, due: 9 * DAY })
  await (await above($)).press({ key: 'eng-missed' })
  const after = stored(w)[0]
  expect(after?.star).toEqual({ step: 0, due: 11 * DAY })
  expect(JSON.stringify(w.store.get('log'))).not.toContain('這樣說可以')
  expect(w.toasts.at(-1)).toContain('review done, 0/1 recalled')
  expect(await stats($, clock, w)).toContain('model calls 1, failed 0')
})

test('回想練習：換到下一題或結束練習後，晚回來的比對不顯示在別題上', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock, { log: [seed('a', 1), seed('b', 2)] })
  w.replies = [FEEDBACK('第一題的比對')]
  w.delays = [5000]
  await eng($, clock, 'review')
  await (await above($)).input({ key: 'eng-try', text: 'First try here' })
  await clock.advance(0)
  await (await above($)).press({ key: 'eng-recalled' })
  await (await above($)).press({ key: 'eng-show' })
  await clock.advance(5000)
  await clock.settle()
  const shown = await texts(await above($))
  expect(shown).toContain('Review 2/2')
  expect(shown).not.toContain('第一題的比對')
  expect(shown).not.toContain('比對')
  w.replies = [FEEDBACK('最後一題的比對')]
  w.delays = [5000]
  await eng($, clock, 'review')
  await (await above($)).input({ key: 'eng-try', text: 'Last try here' })
  await clock.advance(0)
  await (await above($)).press({ key: 'eng-recalled' })
  await (await above($)).press({ key: 'eng-show' })
  await (await above($)).press({ key: 'eng-recalled' })
  await eng($, clock, 'review')
  await clock.advance(5000)
  await clock.settle()
  expect(await texts(await above($))).not.toContain('最後一題的比對')
})

test('parseFeedback：沒有 feedback 字串或空白就當讀不懂', () => {
  expect(parseFeedback('ok {"feedback":" 可以。 "}')).toBe('可以。')
  expect(parseFeedback('{"feedback":""}')).toBeNull()
  expect(parseFeedback('{"feedback":3}')).toBeNull()
  expect(parseFeedback('{"feedback":')).toBeNull()
  expect(parseFeedback('null')).toBeNull()
  expect(parseFeedback('no json')).toBeNull()
})

test('收藏鍵：按一次收藏、再按一次取消，紀錄跟著變', async ($, on) => {
  const clock = mock.clock(on, { now: 10 * DAY })
  const w = world(on, clock)
  await ask($, clock, ZH_Q)
  const ui = await above($)
  expect((await ui.findAll({ type: 'Button', key: 'eng-star' }))[0]?.props.label).toBe('☆')
  await ui.press({ key: 'eng-star' })
  expect((await (await above($)).findAll({ type: 'Button', key: 'eng-star' }))[0]?.props.label).toBe('★')
  expect((stored(w))[0]?.star).toEqual({ step: 0, due: 11 * DAY })
  await (await above($)).press({ key: 'eng-star' })
  expect((await (await above($)).findAll({ type: 'Button', key: 'eng-star' }))[0]?.props.label).toBe('☆')
  expect((stored(w))[0]?.star).toBeUndefined()
})

test('只留最近 200 則：收藏的不會被擠掉', () => {
  const log = [seed('old', 0, { star: { step: 0, due: 0 } }), ...Array.from({ length: 201 }, (_, i) => seed(`n${i}`, i + 1))]
  const kept = trim(log)
  expect(kept).toHaveLength(201)
  expect(kept[0]?.id).toBe('old')
  expect(kept.some(x => x.id === 'n0')).toBe(false)
  expect(kept.at(-1)?.id).toBe('n200')
})

test('間隔：答對往後一格（1、3、7、14 天），答錯退回 1 天，最後一格維持 14 天', () => {
  expect(nextStar({ step: 0, due: 0 }, true, 0)).toEqual({ step: 1, due: 3 * DAY })
  expect(nextStar({ step: 1, due: 0 }, true, 0)).toEqual({ step: 2, due: 7 * DAY })
  expect(nextStar({ step: 2, due: 0 }, true, 0)).toEqual({ step: 3, due: 14 * DAY })
  expect(nextStar({ step: 3, due: 0 }, true, 0)).toEqual({ step: 3, due: 14 * DAY })
  expect(nextStar({ step: 2, due: 0 }, false, 5)).toEqual({ step: 0, due: 5 + DAY })
  expect(dueOf([seed('a', 1, { star: { step: 0, due: 9 } }), seed('b', 2, { star: { step: 0, due: 3 } }), seed('c', 3, { star: { step: 0, due: 11 } }), seed('d', 4)], 10).map(x => x.id)).toEqual(['b', 'a'])
})

test('/eng review：先出到期的收藏，不足 5 則再補複習最少的；答對答錯改下次到期日', async ($, on) => {
  const clock = mock.clock(on, { now: 10 * DAY })
  const log = [
    seed('later', 60, { reviews: 0, star: { step: 0, due: 12 * DAY } }),
    seed('due', 2, { reviews: 0, star: { step: 1, due: 9 * DAY } }),
    seed('few', 50, { reviews: 0 }),
    ...Array.from({ length: 5 }, (_, i) => seed(`many${i}`, 1 + i, { reviews: 5 })),
  ]
  const w = world(on, clock, { log })
  await eng($, clock, 'review')
  expect(w.toasts.at(-1)).toContain('review of 5 (1 starred due)')
  expect(await texts(await above($))).toContain('問題 due 的示範句子')
  await (await above($)).press({ key: 'eng-show' })
  await (await above($)).press({ key: 'eng-recalled' })
  expect(await texts(await above($))).toContain('問題 few 的示範句子')
  await (await above($)).press({ key: 'eng-show' })
  await (await above($)).press({ key: 'eng-missed' })
  expect(await texts(await above($))).toContain('問題 later 的示範句子')
  await (await above($)).press({ key: 'eng-show' })
  await (await above($)).press({ key: 'eng-missed' })
  const after = stored(w)
  expect(after.find(x => x.id === 'due')?.star).toEqual({ step: 2, due: 17 * DAY })
  expect(after.find(x => x.id === 'later')?.star).toEqual({ step: 0, due: 11 * DAY })
  expect(after.find(x => x.id === 'few')?.star).toBeUndefined()
})

test('/eng review：到期的收藏超過 5 則時只出 5 則', async ($, on) => {
  const clock = mock.clock(on, { now: 10 * DAY })
  const w = world(on, clock, { log: Array.from({ length: 7 }, (_, i) => seed(`d${i}`, i, { star: { step: 0, due: i } })) })
  await eng($, clock, 'review')
  expect(w.toasts.at(-1)).toContain('review of 5 (5 starred due)')
})

test('每天提醒一次：有畫面的 session 第一次開、有到期才提醒；claude -p 不提醒', async ($, on) => {
  const clock = mock.clock(on, { now: Date.UTC(2026, 0, 10, 12) })
  const w = world(on, clock, { log: [seed('due', 1, { star: { step: 0, due: 0 } })] })
  await start($, clock, null)
  expect(w.toasts).toEqual([])
  await start($, clock)
  expect(w.toasts).toEqual(['eng-coach: 1 starred hint due for review today. /eng review'])
  await start($, clock)
  expect(w.toasts).toHaveLength(1)
  await clock.advance(DAY)
  await start($, clock)
  expect(w.toasts).toHaveLength(2)
})

test('沒有到期的收藏時不提醒，之後到期了當天還會提醒', async ($, on) => {
  const clock = mock.clock(on, { now: Date.UTC(2026, 0, 10, 1) })
  const w = world(on, clock, { log: [seed('soon', 1, { star: { step: 0, due: Date.UTC(2026, 0, 10, 2) } })] })
  await start($, clock)
  expect(w.toasts).toEqual([])
  await clock.advance(2 * 3_600_000)
  await start($, clock)
  expect(w.toasts).toHaveLength(1)
})

test('/eng off 時不提醒', async ($, on) => {
  const clock = mock.clock(on, { now: Date.UTC(2026, 0, 10, 12) })
  const w = world(on, clock, { log: [seed('due', 1, { star: { step: 0, due: 0 } })], settings: { isOn: false, zh: true, en: true } })
  await start($, clock)
  expect(w.toasts).toEqual([])
})

test('/eng last：把最近一則提示叫回提示列；沒有紀錄時說沒有', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await eng($, clock, 'last')
  expect(w.toasts.at(-1)).toBe('eng-coach: no hint yet')
  w.replies = [hintOf('Older one'), hintOf('Newer one')]
  await ask($, clock, ZH_Q)
  await clock.advance(1)
  await ask($, clock, ZH_Q)
  await (await above($)).press({ key: 'eng-dismiss' })
  expect(await texts(await above($))).not.toContain('Newer one')
  await eng($, clock, 'last')
  expect(await texts(await above($))).toContain('Newer one')
})

test('/eng stats 印出收藏幾則、到期幾則', async ($, on) => {
  const clock = mock.clock(on, { now: 10 * DAY })
  const log = [seed('a', 1, { star: { step: 0, due: 9 * DAY } }), seed('b', 2, { star: { step: 0, due: 11 * DAY } }), seed('c', 3)]
  const w = world(on, clock, { log, stats: { shown: 0, expanded: 'bad' } })
  const line = await stats($, clock, w)
  expect(line).toContain('starred 2, due 1')
  expect(line).toContain('expanded 0 (-)')
})

test('/eng clear 保留收藏；/eng clear all 連收藏一起清；計數都保留', async ($, on) => {
  const clock = mock.clock(on)
  const log = [seed('keep', 1, { star: { step: 0, due: 9 } }), seed('drop', 2)]
  const w = world(on, clock, { log, stats: { shown: 3 } })
  await eng($, clock, 'clear')
  expect((stored(w)).map(x => x.id)).toEqual(['keep'])
  expect(w.toasts.at(-1)).toContain('kept 1 starred')
  await eng($, clock, 'clear all')
  expect(stored(w)).toEqual([])
  await eng($, clock, 'review')
  expect(w.toasts.at(-1)).toContain('nothing to review')
  expect(await stats($, clock, w)).toContain('shown 3')
})

test('/eng off 之後不觸發；/eng mode en 只留英文模式', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await eng($, clock, 'off')
  await ask($, clock, ZH_Q)
  expect(w.asks).toEqual([])
  await eng($, clock, 'on')
  await eng($, clock, 'mode en')
  await ask($, clock, ZH_Q)
  expect(w.asks).toEqual([])
  await eng($, clock, 'mode both')
  await ask($, clock, ZH_Q)
  expect(w.asks).toHaveLength(1)
  await eng($, clock, '')
  expect(w.toasts.at(-1)).toContain(': on, both modes.')
  await eng($, clock, 'mode en')
  await eng($, clock, '')
  expect(w.toasts.at(-1)).toContain(': on, en mode only.')
  await eng($, clock, 'mode zh')
  await eng($, clock, 'mode bogus')
  await ask($, clock, EN_Q)
  expect(w.asks).toHaveLength(1)
  await eng($, clock, '')
  expect(w.toasts.at(-1)).toContain(': on, zh mode only.')
  await eng($, clock, 'off')
  await eng($, clock, '')
  expect(w.toasts.at(-1)).toContain(': off.')
})

test('提示只畫在產生它的 session：本機存的紀錄不會畫到別的 session', async ($, on) => {
  mock.clock(on)
  mock.store(on, { log: [seed('1', 1, { isShown: false })], hint: '1' })
  on('ui.render', { component: 'AbovePrompt' }, ($$, e) => $$.ui.resolve(e).Text({ children: 'engine' }))
  expect(await texts(await above($))).toBe('engine')
})

test('/eng off 已經關著時再打一次，不重複計數', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await eng($, clock, 'off')
  await eng($, clock, 'off')
  expect(await stats($, clock, w)).toContain('turned off 1')
})

test('指令的輸出不進主對話：只用 toast，不回 text 或 context', async ($, on) => {
  const clock = mock.clock(on)
  world(on, clock)
  const r = await eng($, clock, 'stats')
  expect(r.text).toBeUndefined()
  expect(r.context).toBeUndefined()
})

test('提問原樣放行：不加 context、不改文字', async ($, on) => {
  const clock = mock.clock(on)
  world(on, clock)
  const r = await ask($, clock, ZH_Q)
  expect(r).toEqual({ text: ZH_Q })
})

test('parseHint：缺欄位或 CEFR 項目不對就當讀不懂', () => {
  expect(parseHint(ZH_HINT)).toMatchObject({ skip: false, cefr: 'vocabulary' })
  expect(parseHint('{"skip":true}')).toEqual({ skip: true })
  expect(parseHint('{"skip":false,"text":"x","point":"y","why":"z","cefr":"style"}')).toBeNull()
  expect(parseHint('sure! here you go')).toBeNull()
  expect(parseHint('{"skip":false,"point":"y","why":"z","cefr":"grammar"}')).toBeNull()
  expect(parseHint('{"skip":false,"text":" ","point":"y","why":"z","cefr":"grammar"}')).toBeNull()
})

test('本機紀錄裡格式不對的項目略過，不讓 mod 出錯', async ($, on) => {
  const clock = mock.clock(on)
  const log = [seed('good', 1), { id: 'bad' }, seed('s1', 2, { star: 'x' as never }), seed('s2', 3, { star: { step: '1', due: 0 } as never }), seed('s3', 4, { star: null as never }), null]
  const w = world(on, clock, { log })
  await eng($, clock, 'review')
  expect(w.toasts.at(-1)).toContain('review of 1 ')
})

test('收藏的不會被擠掉：新提示存進紀錄時只留最近 200 則沒收藏的', async ($, on) => {
  const clock = mock.clock(on, { now: 1000 })
  const log = [seed('star', 0, { star: { step: 0, due: 0 } }), ...Array.from({ length: 200 }, (_, i) => seed(`n${i}`, i + 1))]
  const w = world(on, clock, { log })
  await ask($, clock, ZH_Q)
  const after = stored(w)
  expect(after).toHaveLength(201)
  expect(after[0]?.id).toBe('star')
  expect(after.some(x => x.id === 'n0')).toBe(false)
})

test('別的 mod 擋掉提問時不送模型', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  w.drop = true
  await ask($, clock, ZH_Q)
  expect(w.asks).toEqual([])
})

test('Claude 自己送的提問（isMeta）不觸發', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await $.prompt.submit({ text: ZH_Q, wait: false, origin: { kind: 'composer' }, isMeta: true })
  await clock.settle()
  expect(w.asks).toEqual([])
})

test('打斜線指令時，正在顯示的提示不會被清掉', async ($, on) => {
  const clock = mock.clock(on)
  world(on, clock)
  await ask($, clock, ZH_Q)
  await $.prompt.submit({ text: '/eng stats 這個設定為什麼在測試環境下不會生效', wait: false, origin: { kind: 'composer' }, command: { name: 'eng', args: 'stats' } })
  await clock.settle()
  expect(await texts(await above($))).toContain('Why does this hook')
})

test('沒經過 session.start（例如重新載入後）展開時也讀得到版本；版本不是字串時不顯示', async ($, on) => {
  const clock = mock.clock(on)
  const w = world(on, clock)
  await ask($, clock, ZH_Q)
  await (await above($)).press({ key: 'eng-toggle' })
  expect(await texts(await above($))).toContain('eng-coach v9.9.9')
  w.manifest = JSON.stringify({ version: 3 })
  await start($, clock)
  expect(await texts(await above($))).not.toContain('vundefined')
  expect(await texts(await above($))).not.toContain('v3')
})

test('展開後看得到 mod 版本', async ($, on) => {
  const clock = mock.clock(on)
  world(on, clock)
  await start($, clock)
  await ask($, clock, ZH_Q)
  await (await above($)).press({ key: 'eng-toggle' })
  expect(await texts(await above($))).toContain('eng-coach v9.9.9')
})
