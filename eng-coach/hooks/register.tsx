import type { EngineInterface, PromptSubmitInput, Register } from 'claude-code'

export type Mode = 'zh' | 'en'
export type Cefr = 'grammar' | 'vocabulary' | 'precision'
export type Star = { step: number; due: number }
export type Entry = {
  id: string
  at: number
  mode: Mode
  source: string
  text: string
  point: string
  why: string
  cefr: Cefr
  isShown: boolean
  isExpanded: boolean
  reviews: number
  star?: Star
}
export type Settings = { isOn: boolean; zh: boolean; en: boolean }
export type Stats = { shown: number; expanded: number; reviews: number; recalled: number; asked: number; offs: number; failures: number; fine: number }
export type Feedback = { kind: 'wait' } | { kind: 'miss' } | { kind: 'done'; text: string }
export type Review = { items: Entry[]; at: number; isRevealed: boolean; recalled: number; typed: string; check: number; feedback: Feedback | null }

const MODEL = 'haiku'
const TIMEOUT_MS = 20_000
const KEEP = 200
const REVIEW_SIZE = 5
const MIN_CJK = 6
const MIN_WORDS = 4
const MAX_QUOTED_CJK = 12
const MIN_FUNCTION_WORDS = 2
const FUNCTION_WORDS = new Set(['a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'do', 'does', 'did', 'i', 'you', 'it', 'we', 'they', 'my', 'your', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'from', 'when', 'why', 'how', 'what', 'which', 'where', 'can', 'could', 'should', 'would', 'will', 'not', 'and', 'but', 'or', 'this', 'that', 'there', 'after', 'before'])
const MAX_CHARS = 800
const MAX_LINES = 8
const MAX_SYMBOL_RATIO = 0.15
const DAY = 86_400_000
const INTERVALS = [1, 3, 7, 14]

const DEFAULT_SETTINGS: Settings = { isOn: true, zh: true, en: true }
const ZERO: Stats = { shown: 0, expanded: 0, reviews: 0, recalled: 0, asked: 0, offs: 0, failures: 0, fine: 0 }
const CEFR_LABEL: Record<Cefr, string> = {
  grammar: 'Grammatical accuracy',
  vocabulary: 'Vocabulary range',
  precision: 'Propositional precision',
}
const DIM = 'inactive'
const ACCENT = 'suggestion'
const GOOD = 'success'
const OK_TEXT = '這句不用改'
const MISS_TEXT = 'eng-coach：這則沒有檢查到（模型逾時或回覆讀不懂）'
const WAIT_FEEDBACK = '比對中…'
const MISS_FEEDBACK = 'eng-coach：這次沒有比對到（模型逾時或回覆讀不懂）'
const LABEL: Record<Mode, string> = { zh: ' EN ', en: ' FIX ' }
const BAR = '▌'
const BAR_COLUMNS = 2
const CHROME_COLUMNS = 30
const SLACK_ROWS = 3

const RULES = [
  'You coach a Taiwanese software engineer who writes questions to an AI coding assistant. Target level: CEFR B2 to C1.',
  'Reply with ONLY one line of JSON: {"skip":false,"text":"...","point":"...","why":"...","cefr":"grammar|vocabulary|precision"}',
  'If the input mode is zh: text is how a fluent engineer would ask the same question in natural English. Never skip.',
  'If the input mode is en: text is the question rewritten with the fewest changes that make it correct and natural. If it is already correct and natural, reply {"skip":true}.',
  'Keep code, identifiers, paths, commands and product names exactly as written.',
  'Chinese words inside an English question are quoted screen text or names: keep them exactly as written, do not translate them, and do not treat them as errors.',
  'point: the one most useful expression or fix, in Traditional Chinese, quoting the English words, at most 60 characters.',
  'why: one sentence in Traditional Chinese on why it is said that way, at most 80 characters.',
  'cefr: grammar for grammatical accuracy, vocabulary for word choice and collocation, precision for saying exactly what is meant.',
].join('\n')

const COMPARE_RULES = [
  'You check how a Taiwanese software engineer recalled an English sentence. Target level: CEFR B2 to C1.',
  'Reply with ONLY one line of JSON: {"feedback":"..."}',
  'feedback: in Traditional Chinese, one or two short sentences on where the learner sentence differs from the suggested one: grammar, word choice, or a change in meaning. Quote the English words.',
  'If the learner sentence is correct and natural and keeps the meaning, even when worded differently, say in one short sentence that it is fine.',
  'Keep code, identifiers, paths, commands and product names exactly as written.',
].join('\n')

let version = ''
let current: Entry | null = null
let notice: 'ok' | 'miss' | null = null
let isOpen = false
let latest = 0
let review: Review | null = null
let checks = 0

export function modeOf(raw: string): Mode | null {
  const text = raw.trim()
  if (text.startsWith('/') || text.startsWith('!')) return null
  if (text.includes('```') || text.length > MAX_CHARS || text.split('\n').length > MAX_LINES) return null
  const symbols = (text.match(/[{}()[\];=<>$\\|`]/g) ?? []).length
  if (symbols / text.length > MAX_SYMBOL_RATIO) return null
  const cjk = (text.match(/[㐀-鿿]/g) ?? []).length
  const latin = (text.match(/[A-Za-z]/g) ?? []).length
  const words = text.split(/\s+/).map(w => w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '')).filter(w => /^[A-Za-z][a-z]*(?:'[a-z]+)?$/.test(w))
  const isEnglishLed = cjk <= MAX_QUOTED_CJK && /[A-Za-z]/.test(text.match(/[A-Za-z㐀-鿿]/)?.[0] ?? '')
  if (isEnglishLed && words.length >= MIN_WORDS && words.filter(w => FUNCTION_WORDS.has(w.toLowerCase())).length >= MIN_FUNCTION_WORDS) return 'en'
  if (cjk >= MIN_CJK && cjk * 2 >= latin) return 'zh'
  if (cjk === 0 && (text.match(/[A-Za-z]+(?:'[a-z]+)?/g) ?? []).length >= MIN_WORDS) return 'en'
  return null
}

export function parseHint(raw: string): { skip: true } | { skip: false; text: string; point: string; why: string; cefr: Cefr } | null {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end < start) return null
  let data: unknown
  try {
    data = JSON.parse(raw.slice(start, end + 1))
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const o = data as Record<string, unknown>
  if (o.skip === true) return { skip: true }
  const { text, point, why, cefr } = o
  if (typeof text !== 'string' || typeof point !== 'string' || typeof why !== 'string') return null
  if (cefr !== 'grammar' && cefr !== 'vocabulary' && cefr !== 'precision') return null
  if (text.trim() === '' || point.trim() === '') return null
  return { skip: false, text: text.trim(), point: point.trim(), why: why.trim(), cefr }
}

export function parseFeedback(raw: string): string | null {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start < 0 || end < start) return null
  let data: unknown
  try {
    data = JSON.parse(raw.slice(start, end + 1))
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null) return null
  const feedback = (data as Record<string, unknown>).feedback
  return typeof feedback === 'string' && feedback.trim() !== '' ? feedback.trim() : null
}

export function trim(log: Entry[]): Entry[] {
  const loose = log.filter(x => x.star === undefined)
  const cut = new Set(loose.slice(0, Math.max(0, loose.length - KEEP)).map(x => x.id))
  return log.filter(x => !cut.has(x.id))
}

export function dueOf(log: Entry[], now: number): Entry[] {
  return log.filter(x => x.star !== undefined && x.star.due <= now).sort((a, b) => (a.star?.due ?? 0) - (b.star?.due ?? 0))
}

export function nextStar(star: Star, isRecalled: boolean, now: number): Star {
  const step = isRecalled ? Math.min(star.step + 1, INTERVALS.length - 1) : 0
  return { step, due: now + (INTERVALS[step] ?? 1) * DAY }
}

export function barRows(lines: string[], columns: number): number {
  const width = Math.max(1, columns - BAR_COLUMNS - CHROME_COLUMNS)
  return lines.reduce((n, line) => n + Math.ceil(Math.max(1, 2 * line.length) / width), SLACK_ROWS)
}

function dayOf(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

async function settingsOf($: EngineInterface): Promise<Settings> {
  const s = await $.store.get('settings')
  if (typeof s !== 'object' || s === null) return DEFAULT_SETTINGS
  const o = s as Record<string, unknown>
  return {
    isOn: typeof o.isOn === 'boolean' ? o.isOn : DEFAULT_SETTINGS.isOn,
    zh: typeof o.zh === 'boolean' ? o.zh : DEFAULT_SETTINGS.zh,
    en: typeof o.en === 'boolean' ? o.en : DEFAULT_SETTINGS.en,
  }
}

async function statsOf($: EngineInterface): Promise<Stats> {
  const s = await $.store.get('stats')
  if (typeof s !== 'object' || s === null) return ZERO
  const o = s as Record<string, unknown>
  const n = (k: keyof Stats) => (typeof o[k] === 'number' ? (o[k] as number) : 0)
  return { shown: n('shown'), expanded: n('expanded'), reviews: n('reviews'), recalled: n('recalled'), asked: n('asked'), offs: n('offs'), failures: n('failures'), fine: n('fine') }
}

async function bump($: EngineInterface, change: Partial<Stats>) {
  const s = await statsOf($)
  const next = { ...s }
  for (const [k, v] of Object.entries(change) as [keyof Stats, number][]) next[k] = s[k] + v
  await $.store.set('stats', next)
}

function isStar(x: unknown): x is Star {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  return typeof o.step === 'number' && typeof o.due === 'number'
}

function isEntry(x: unknown): x is Entry {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  return typeof o.id === 'string' && typeof o.at === 'number' && (o.mode === 'zh' || o.mode === 'en')
    && typeof o.source === 'string' && typeof o.text === 'string' && typeof o.point === 'string' && typeof o.why === 'string'
    && (o.cefr === 'grammar' || o.cefr === 'vocabulary' || o.cefr === 'precision')
    && typeof o.isShown === 'boolean' && typeof o.isExpanded === 'boolean' && typeof o.reviews === 'number'
    && (o.star === undefined || isStar(o.star))
}

async function logOf($: EngineInterface): Promise<Entry[]> {
  const l = await $.store.get('log')
  return Array.isArray(l) ? l.filter(isEntry) : []
}

async function setEntry($: EngineInterface, id: string, change: Partial<Entry>) {
  const log = await logOf($)
  await $.store.set('log', log.map(x => (x.id === id ? { ...x, ...change } : x)))
}

async function consider($: EngineInterface, e: PromptSubmitInput) {
  if (e.origin.kind !== 'composer' && e.origin.kind !== 'bridge') return
  if (e.command !== undefined || e.isMeta) return
  if ((await $.session.surfaces()).length === 0) return
  const settings = await settingsOf($)
  if (!settings.isOn) return
  if (current !== null || notice !== null) {
    current = null
    notice = null
    $.ui.invalidate('ui.render')
  }
  const mode = modeOf(e.text)
  if (mode === null || !settings[mode]) return
  latest += 1
  const ticket = latest
  $.clock.after(0, () => void coach($, mode, e.text.trim(), ticket))
}

async function coach($: EngineInterface, mode: Mode, source: string, ticket: number) {
  const at = await $.clock.now()
  await bump($, { asked: 1 })
  const r = await $.model
    .complete({ model: MODEL, system: RULES, prompt: `mode: ${mode}\ninput:\n${source}`, effort: 'low', maxTokens: 400, timeoutMs: TIMEOUT_MS })
    .catch((err: unknown) => ({ isAnswered: false as const, reason: String(err) }))
  const hint = r.isAnswered ? parseHint(r.text) : null
  if (hint === null) {
    await bump($, { failures: 1 })
    $.ui.log(`eng-coach: no hint (${r.isAnswered ? 'unreadable reply' : r.reason})`)
    if (ticket !== latest) return
    notice = 'miss'
    $.ui.invalidate('ui.render')
    return
  }
  if (hint.skip) {
    await bump($, { fine: 1 })
    if (ticket !== latest) return
    notice = 'ok'
    $.ui.invalidate('ui.render')
    return
  }
  const entry: Entry = { id: `${at}-${ticket}`, at, mode, source, text: hint.text, point: hint.point, why: hint.why, cefr: hint.cefr, isShown: false, isExpanded: false, reviews: 0 }
  await $.store.set('log', trim([...(await logOf($)), entry]))
  if (ticket !== latest) return
  current = entry
  isOpen = false
  $.ui.invalidate('ui.render')
}

function usage(settings: Settings): string {
  const state = !settings.isOn ? 'off' : settings.zh && settings.en ? 'on, both modes' : settings.zh ? 'on, zh mode only' : settings.en ? 'on, en mode only' : 'on, both modes off'
  return `eng-coach ${version}: ${state}. /eng on | off | mode zh|en|both | review | last | stats | clear [all]`
}

async function startReview($: EngineInterface): Promise<string> {
  const log = await logOf($)
  if (log.length === 0) return 'eng-coach: nothing to review yet'
  const due = dueOf(log, await $.clock.now())
  const rest = log.filter(x => !due.includes(x)).sort((a, b) => a.reviews - b.reviews || a.at - b.at)
  const items = [...due, ...rest].slice(0, REVIEW_SIZE)
  review = { items, at: 0, isRevealed: false, recalled: 0, typed: '', check: 0, feedback: null }
  $.ui.invalidate('ui.render')
  return `eng-coach: review of ${items.length} (${Math.min(due.length, REVIEW_SIZE)} starred due), above the prompt. Type your version, or press Show.`
}

function reveal($: EngineInterface, typed: string) {
  const r = review
  if (r === null) return
  const entry = r.items[r.at]
  if (typed === '' || entry === undefined) {
    review = { ...r, isRevealed: true, typed }
    $.ui.invalidate('ui.render')
    return
  }
  checks += 1
  const ticket = checks
  review = { ...r, isRevealed: true, typed, check: ticket, feedback: { kind: 'wait' } }
  $.ui.invalidate('ui.render')
  $.clock.after(0, () => void compare($, entry, typed, ticket))
}

async function compare($: EngineInterface, entry: Entry, typed: string, ticket: number) {
  await bump($, { asked: 1 })
  const r = await $.model
    .complete({ model: MODEL, system: COMPARE_RULES, prompt: `original question:\n${entry.source}\nsuggested:\n${entry.text}\nlearner:\n${typed}`, effort: 'low', maxTokens: 300, timeoutMs: TIMEOUT_MS })
    .catch((err: unknown) => ({ isAnswered: false as const, reason: String(err) }))
  const text = r.isAnswered ? parseFeedback(r.text) : null
  if (text === null) {
    await bump($, { failures: 1 })
    $.ui.log(`eng-coach: no feedback (${r.isAnswered ? 'unreadable reply' : r.reason})`)
  }
  if (review === null || review.check !== ticket) return
  review = { ...review, feedback: text === null ? { kind: 'miss' } : { kind: 'done', text } }
  $.ui.invalidate('ui.render')
}

async function answer($: EngineInterface, isRecalled: boolean) {
  const r = review
  if (r === null) return
  const entry = r.items[r.at]
  const recalled = r.recalled + (isRecalled ? 1 : 0)
  review = r.at + 1 >= r.items.length ? null : { ...r, at: r.at + 1, isRevealed: false, recalled, typed: '', check: 0, feedback: null }
  $.ui.invalidate('ui.render')
  if (entry !== undefined) {
    const change: Partial<Entry> = { reviews: entry.reviews + 1 }
    if (entry.star !== undefined) change.star = nextStar(entry.star, isRecalled, await $.clock.now())
    await setEntry($, entry.id, change)
  }
  if (review === null) {
    await bump($, { reviews: 1, recalled })
    $.ui.toast(`eng-coach: review done, ${recalled}/${r.items.length} recalled`)
  }
}

async function remind($: EngineInterface) {
  if (!(await settingsOf($)).isOn) return
  const now = await $.clock.now()
  const today = dayOf(now)
  if ((await $.store.get('remindedOn')) === today) return
  const due = dueOf(await logOf($), now).length
  if (due === 0) return
  await $.store.set('remindedOn', today)
  $.ui.toast(`eng-coach: ${due} starred hint${due === 1 ? '' : 's'} due for review today. /eng review`, { timeoutMs: 8000 })
}

async function readVersion($: EngineInterface) {
  try {
    const manifest: unknown = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`))
    const v = typeof manifest === 'object' && manifest !== null ? (manifest as Record<string, unknown>).version : undefined
    version = typeof v === 'string' ? `v${v}` : ''
  } catch (err) {
    version = ''
    $.ui.log(`eng-coach: could not read its plugin.json: ${String(err)}`)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await readVersion($)
    try {
      await $.command.register({ name: 'eng', description: 'eng-coach: on | off | mode zh|en|both | review | last | stats | clear [all]', argumentHint: 'on|off|mode|review|last|stats|clear' })
    } catch (err) {
      $.ui.log(`eng-coach: could not register /eng: ${String(err)}`)
    }
    if (e.surface !== null) await remind($).catch((err: unknown) => $.ui.log(`eng-coach: ${String(err)}`))
    return result
  })

  on('prompt.submit', async ($, e, next) => {
    const result = await next(e)
    if (result.drop === undefined) {
      await consider($, e).catch((err: unknown) => $.ui.log(`eng-coach: ${String(err)}`))
    }
    return result
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'eng' }, async ($, e) => {
    const [verb = '', arg = ''] = e.args.trim().split(/\s+/)
    const settings = await settingsOf($)
    let text = usage(settings)
    if (verb === 'on') {
      await $.store.set('settings', { ...settings, isOn: true })
      text = 'eng-coach: on'
    } else if (verb === 'off') {
      if (settings.isOn) {
        await $.store.set('settings', { ...settings, isOn: false })
        await bump($, { offs: 1 })
      }
      current = null
      notice = null
      review = null
      text = 'eng-coach: off (/eng on to turn it back on)'
    } else if (verb === 'mode') {
      if (arg === 'zh' || arg === 'en' || arg === 'both') {
        const next = { ...settings, zh: arg !== 'en', en: arg !== 'zh' }
        await $.store.set('settings', next)
        text = usage(next)
      }
    } else if (verb === 'review') {
      text = await startReview($)
    } else if (verb === 'last') {
      const last = [...(await logOf($))].sort((a, b) => b.at - a.at)[0]
      if (last === undefined) {
        text = 'eng-coach: no hint yet'
      } else {
        current = last
        notice = null
        isOpen = false
        text = 'eng-coach: the last hint is back above the prompt'
      }
    } else if (verb === 'stats') {
      const s = await statsOf($)
      const log = await logOf($)
      const starred = log.filter(x => x.star !== undefined).length
      const due = dueOf(log, await $.clock.now()).length
      const rate = s.shown === 0 ? '-' : `${Math.round((s.expanded / s.shown) * 100)}%`
      text = `eng-coach: shown ${s.shown} · expanded ${s.expanded} (${rate}) · reviews ${s.reviews}, recalled ${s.recalled} · starred ${starred}, due ${due} · turned off ${s.offs} · model calls ${s.asked}, failed ${s.failures} · no change needed ${s.fine}`
    } else if (verb === 'clear') {
      if (arg === 'all') {
        await $.store.delete('log')
        text = 'eng-coach: cleared every saved hint, starred ones too (the counters in /eng stats stay)'
      } else {
        const kept = (await logOf($)).filter(x => x.star !== undefined)
        await $.store.set('log', kept)
        text = `eng-coach: cleared the saved hints, kept ${kept.length} starred (/eng clear all clears those too; the counters stay)`
      }
      current = null
      notice = null
      review = null
    }
    $.ui.invalidate('ui.render')
    $.ui.toast(text, { timeoutMs: 8000 })
    return {}
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || e.props.isWorking) return next(e)
    const r = review
    if (r !== null) {
      const entry = r.items[r.at]
      if (entry === undefined) return next(e)
      const below = await next(e)
      const { Box, Button, Input, Text } = $.ui.resolve(e)
      const f = r.feedback
      const said = f === null ? '' : f.kind === 'done' ? f.text : f.kind === 'wait' ? WAIT_FEEDBACK : MISS_FEEDBACK
      const rows = barRows([entry.source, r.typed, entry.text, entry.point, entry.why, said], e.props.bodyColumns)
      return (
        <Box flexDirection="column">
          {below}
          <Box key="eng-frame" flexDirection="row" alignItems="stretch">
            <Box key="eng-bar" flexDirection="column" flexShrink={0} minWidth={BAR_COLUMNS}>
              <Box height={0} flexGrow={1} overflow="hidden">
                <Text color={ACCENT}>{Array.from({ length: rows }, () => BAR).join('\n')}</Text>
              </Box>
            </Box>
            <Box flexDirection="column" flexGrow={1} flexShrink={1}>
              <Box key="eng-review" flexDirection="row">
                <Box flexShrink={0} marginRight={1}>
                  <Text color={ACCENT} bold inverse>{` Review ${r.at + 1}/${r.items.length} `}</Text>
                </Box>
                <Box flexGrow={1} flexShrink={1}>
                  <Text wrap="wrap" bold>{entry.source}</Text>
                </Box>
                <Box flexShrink={0} marginLeft={2}>
                  <Text color={DIM}>{entry.mode === 'zh' ? 'In English?' : 'Better?'}</Text>
                </Box>
              </Box>
              {r.isRevealed ? (
                <Box key="eng-review-answer" flexDirection="column">
                  {r.typed !== '' ? <Text color={DIM}>{`you: ${r.typed}`}</Text> : null}
                  <Text bold>{`→ ${entry.text}`}</Text>
                  <Text color={DIM}>{`${entry.point}  [${CEFR_LABEL[entry.cefr]}]`}</Text>
                  <Text color={DIM}>{`原因：${entry.why}`}</Text>
                  {f === null ? null : f.kind === 'done' ? (
                    <Text wrap="wrap" color={ACCENT}>{`比對：${f.text}`}</Text>
                  ) : (
                    <Text wrap="wrap" color={DIM}>{said}</Text>
                  )}
                  <Box flexDirection="row">
                    <Button key="eng-recalled" plain label="y I had it" hotkey="y" onPress={() => answer($, true)} />
                    <Box marginLeft={2}>
                      <Button key="eng-missed" plain label="n Missed" hotkey="n" onPress={() => answer($, false)} />
                    </Box>
                  </Box>
                </Box>
              ) : (
                <Box key="eng-review-ask" flexDirection="column">
                  <Input key="eng-try" label="you: " placeholder="type how you would say it, Enter (ctrl+x tab to focus)" submitLabel="check" autoFocus onSubmit={(value: string) => reveal($, value.trim())} />
                  <Button key="eng-show" plain label="Show without typing" onPress={() => reveal($, '')} />
                </Box>
              )}
            </Box>
          </Box>
        </Box>
      )
    }
    const n = notice
    if (current === null && n !== null) {
      const below = await next(e)
      const { Box, Button, Text } = $.ui.resolve(e)
      const color = n === 'ok' ? GOOD : DIM
      const message = n === 'ok' ? OK_TEXT : MISS_TEXT
      return (
        <Box flexDirection="column">
          {below}
          <Box key="eng-frame" flexDirection="row" alignItems="stretch">
            <Box key="eng-bar" flexDirection="column" flexShrink={0} minWidth={BAR_COLUMNS}>
              <Box height={0} flexGrow={1} overflow="hidden">
                <Text color={color}>{Array.from({ length: barRows([message], e.props.bodyColumns) }, () => BAR).join('\n')}</Text>
              </Box>
            </Box>
            <Box key="eng-notice" flexDirection="row" flexGrow={1} flexShrink={1}>
              {n === 'ok' ? (
                <Box flexShrink={0} marginRight={1}>
                  <Text color={GOOD} bold inverse>{' OK '}</Text>
                </Box>
              ) : null}
              <Box flexGrow={1} flexShrink={1}>
                <Text wrap="wrap" color={DIM}>{message}</Text>
              </Box>
              <Box flexShrink={0} marginLeft={2}>
                <Button key="eng-dismiss" plain label="×" onPress={() => {
                  notice = null
                  $.ui.invalidate('ui.render')
                }} />
              </Box>
            </Box>
          </Box>
        </Box>
      )
    }
    const entry = current
    if (entry === null) return next(e)
    if (!entry.isShown) {
      current = { ...entry, isShown: true }
      try {
        await setEntry($, entry.id, { isShown: true })
        await bump($, { shown: 1 })
      } catch (err) {
        $.ui.log(`eng-coach: could not record a shown hint: ${String(err)}`)
      }
    }
    if (isOpen && version === '') await readVersion($)
    const below = await next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const toggle = async () => {
      if (current === null) return
      isOpen = !isOpen
      $.ui.invalidate('ui.render')
      if (!isOpen || current.isExpanded) return
      current = { ...current, isExpanded: true }
      await bump($, { expanded: 1 })
      await setEntry($, current.id, { isExpanded: true })
    }
    const star = async () => {
      if (current === null) return
      const marked = current.star === undefined ? { step: 0, due: (await $.clock.now()) + DAY } : undefined
      current = { ...current, star: marked }
      $.ui.invalidate('ui.render')
      await setEntry($, current.id, { star: marked })
    }
    const dismiss = () => {
      current = null
      $.ui.invalidate('ui.render')
    }
    const rows = barRows(isOpen ? [entry.text, entry.point, entry.why, ''] : [entry.text], e.props.bodyColumns)
    return (
      <Box flexDirection="column">
        {below}
        <Box key="eng-frame" flexDirection="row" alignItems="stretch">
          <Box key="eng-bar" flexDirection="column" flexShrink={0} minWidth={BAR_COLUMNS}>
            <Box height={0} flexGrow={1} overflow="hidden">
              <Text color={ACCENT}>{Array.from({ length: rows }, () => BAR).join('\n')}</Text>
            </Box>
          </Box>
          <Box flexDirection="column" flexGrow={1} flexShrink={1}>
            <Box key="eng-hint" flexDirection="row">
              <Box flexShrink={0}>
                <Button key="eng-toggle" plain label={isOpen ? '▾' : '▸'} onPress={toggle} />
                <Box marginRight={1}>
                  <Text color={ACCENT} bold inverse>{LABEL[entry.mode]}</Text>
                </Box>
              </Box>
              <Box flexGrow={1} flexShrink={1}>
                <Text wrap="wrap" bold>{entry.text}</Text>
              </Box>
              <Box flexShrink={0} marginLeft={2}>
                <Button key="eng-star" plain label={entry.star === undefined ? '☆' : '★'} onPress={star} />
                <Box marginLeft={1}>
                  <Button key="eng-dismiss" plain label="×" onPress={dismiss} />
                </Box>
              </Box>
            </Box>
            {isOpen ? (
              <Box key="eng-detail" flexDirection="column" marginLeft={2}>
                <Text>{`重點：${entry.point}`}</Text>
                <Text>{`原因：${entry.why}`}</Text>
                <Text color={DIM}>{`[${CEFR_LABEL[entry.cefr]}]  eng-coach ${version}`}</Text>
              </Box>
            ) : null}
          </Box>
        </Box>
      </Box>
    )
  })
}
