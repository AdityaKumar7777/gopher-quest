import { lazy, Suspense, useState, useRef, useEffect, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  Zap,
  CodeXml,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  List,
  Settings,
  CircleHelp,
  Play,
  Check,
  LoaderCircle,
  X,
  ArrowRight,
  LockKeyhole,
  RotateCcw,
  Maximize,
  Minimize,
  CloudCheck,
  Terminal,
  Trash2,
  Flag,
  Copy,
  CheckCheck,
  CircleCheck,
  FlaskConical,
  Minus,
  Plus,
  Trophy,
} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource/jersey-10/latin-400.css'
import './style.css'
import { draw } from './forest'

const browserMode = import.meta.env.MODE === 'browser'
const Editor = lazy(() => import('./editor'))
type Level = {
  id: string
  title: string
  xp: number
  story: string
  topic: string
  concept: string
  example: string
  output: string
  warmup: { code: string; choices: string[]; answer: number; explanation: string }
  task: string
  starter: string
}
type Game = { levels: Level[]; saved: Record<string, { code: string; done: boolean }> }
type Mode = 'run' | 'test'
type Result = {
  ok: boolean
  output: string
  explanation?: string
  passed: number
  total: number
  xp: number
}
type DialogName = 'settings' | 'help' | 'levels' | 'reset' | null
const classes = ['Learn', 'Warm-up', 'Task']
const icons = [BookOpen, Zap, CodeXml]

async function api<T>(path: string, code?: string): Promise<T> {
  if (browserMode) return (await (await import('./browser')).browserApi(path, code)) as T
  const res = await fetch(
    '/api/' + path,
    code === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code }),
        },
  )
  if (!res.ok) throw new Error((await res.text()).trim() || 'Could not reach the game server.')
  return res.status === 204 ? (undefined as T) : res.json()
}
function Art({ portrait = false }: { portrait?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    draw(ref.current!, portrait)
  }, [portrait])
  return <canvas aria-hidden ref={ref} width={portrait ? 48 : 650} height={portrait ? 36 : 100} />
}
function Star() {
  return (
    <svg width="21" height="21" viewBox="0 0 15 15" aria-hidden shapeRendering="crispEdges">
      <path
        fill="#f6973c"
        d="M7 0h1v2h1v2h1v1h5v3h-2v2h-2v2h1v3h-2v-1H9v-1H6v1H5v1H3v-3h1v-2H2V8H0V5h5V4h1V2h1z"
      />
      <path
        fill="#ffdb55"
        d="M7 0h1v2h1v2h1v1h5v1h-2v2h-2v1h-1v2h1v2H9v-1H8v-1H7v1H6v1H4v-2h1V9H4V8H2V6H0V5h5V4h1V2h1z"
      />
      <path fill="#fff7ac" d="M7 3h1v3H5v1H2V6h4V5h1z" />
    </svg>
  )
}
function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="p-6">
        <div className="flex items-center justify-between mb-5">
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
function Prose({ text }: { text: string }) {
  return (
    <>
      {text.split('\n\n').map((p, i) => (
        <p key={i}>{p.split('`').map((s, j) => (j % 2 ? <code key={j}>{s}</code> : s))}</p>
      ))}
    </>
  )
}
function Sample({ code, output }: { code: string; output?: string }) {
  const [copied, set] = useState(false)
  return (
    <div className="sample">
      <button
        className="icon"
        title="Copy example"
        aria-label="Copy example"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(code)
            set(true)
            setTimeout(() => set(false), 1500)
          } catch {
            const range = document.createRange()
            range.selectNodeContents(document.querySelector('.sample pre')!)
            window.getSelection()?.removeAllRanges()
            window.getSelection()?.addRange(range)
          }
        }}
      >
        {copied ? <CheckCheck /> : <Copy />}
      </button>
      <pre>
        {code.split(/("[^"]*"|\b(?:if|for|continue|false|true|\d+)\b|fmt|Println)/g).map((s, i) => (
          <span
            key={i}
            style={{
              color: s.startsWith('"')
                ? '#9be3a6'
                : s === 'fmt' || s === 'Println'
                  ? '#89d6ff'
                  : i % 2
                    ? '#c89aff'
                    : undefined,
            }}
          >
            {s}
          </span>
        ))}
      </pre>
      {output && (
        <div className="sampleOut">
          <span>Output</span>
          <pre>{output}</pre>
        </div>
      )}
    </div>
  )
}
function Lesson({ l, tab, setTab }: { l: Level; tab: number; setTab: (n: number) => void }) {
  const [answer, pick] = useState(-1),
    q = l.warmup
  return (
    <section className="panel lesson">
      <nav aria-label="Lesson steps">
        {classes.map((label, i) => {
          const Icon = icons[i]
          return (
            <button key={label} aria-pressed={i === tab} onClick={() => setTab(i)}>
              <Icon />
              {label}
            </button>
          )
        })}
      </nav>
      <div className="reading">
        {tab === 0 ? (
          <>
            <h2>{l.topic}</h2>
            <Prose text={l.concept} />
            <h3>Example</h3>
            <Sample code={l.example} output={l.output} />
          </>
        ) : tab === 1 ? (
          <>
            <h2>Predict the output</h2>
            <p>What will this code print?</p>
            <Sample code={q.code} />
            <div className="grid gap-2 mt-4">
              {q.choices.map((choice, i) => (
                <button
                  className={
                    'choice ' +
                    (answer === i ? (answer === q.answer ? 'correct' : 'incorrect') : '')
                  }
                  key={choice}
                  onClick={() => pick(i)}
                >
                  <span>{String.fromCharCode(65 + i)}</span>
                  {choice}
                </button>
              ))}
            </div>
            {answer !== -1 && (
              <p role="status">
                {answer === q.answer
                  ? 'Correct! ' + q.explanation
                  : 'Try again. Trace each expression in order.'}
              </p>
            )}
          </>
        ) : (
          <>
            <h2>Your task</h2>
            <Prose text={l.task} />
            <h3>Check your work</h3>
            <p>
              Use <b>Run code</b> to see your program’s output. Choose <b>Run tests</b> to check
              your answer and earn {l.xp} XP on your first pass.
            </p>
          </>
        )}
      </div>
      <div className="lessonFoot">
        {tab > 0 && (
          <button className="secondary" aria-label="Previous step" onClick={() => setTab(tab - 1)}>
            <ChevronLeft />
          </button>
        )}
        {tab < 2 ? (
          <button className="next" onClick={() => setTab(tab + 1)}>
            {tab === 0 ? 'Start warm-up' : answer === q.answer ? 'Start coding' : 'Skip to task'}{' '}
            <ArrowRight />
          </button>
        ) : (
          <button
            className="next"
            onClick={() => {
              const area = document.querySelector<HTMLElement>(
                '.monaco-editor textarea, .monaco-editor .native-edit-context',
              )
              area?.focus()
              area?.scrollIntoView({ block: 'center' })
            }}
          >
            Go to editor <CodeXml />
          </button>
        )}
      </div>
    </section>
  )
}

function App({ initial }: { initial: Game }) {
  const { levels, saved } = initial
  const [done, complete] = useState(
    () => new Set(levels.filter((l) => saved[l.id]?.done).map((l) => l.id)),
  )
  const [index, select] = useState(() => Math.min(done.size, levels.length - 1))
  const [tab, setTab] = useState(0)
  const [modal, show] = useState<DialogName>(null)
  const [size, font] = useState(() => Number(localStorage.getItem('font')) || 15)
  const [expanded, expand] = useState(false)
  const [drafts, setDrafts] = useState(() =>
    Object.fromEntries(levels.map((l) => [l.id, saved[l.id]?.code ?? l.starter])),
  )
  const [status, setStatus] = useState('Saved')
  const [busy, working] = useState<Mode | null>(null)
  const [result, report] = useState<(Partial<Result> & { mode: Mode; error?: string }) | null>(null)
  const [collapsed, collapse] = useState(false)
  const queue = useRef(Promise.resolve())
  const timer = useRef<number | undefined>(undefined)
  const revision = useRef(0)
  const l = levels[index],
    code = drafts[l.id],
    xp = levels.reduce((n, l) => n + (done.has(l.id) ? l.xp : 0), 0)
  const base = Math.floor(xp / 200)
  function change(value: string) {
    if (value === code) return
    setDrafts((d) => ({ ...d, [l.id]: value }))
    report(null)
    setStatus('Saving…')
    clearTimeout(timer.current)
    const rev = ++revision.current
    if (browserMode) {
      void api('levels/' + l.id + '/save', value)
        .then(() => {
          if (rev === revision.current) setStatus('Saved')
        })
        .catch(() => {
          if (rev === revision.current) setStatus('Save failed')
        })
      return
    }
    timer.current = window.setTimeout(() => {
      queue.current = queue.current
        .then(() => api<void>('levels/' + l.id + '/save', value))
        .then(() => {
          if (rev === revision.current) setStatus('Saved')
        })
        .catch(() => {
          if (rev === revision.current) setStatus('Save failed')
        })
    }, 350)
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !document.querySelector('dialog')) expand(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (browserMode || status !== 'Saving…') return
    const flush = () =>
      navigator.sendBeacon(
        '/api/levels/' + l.id + '/save',
        new Blob([JSON.stringify({ code })], { type: 'application/json' }),
      )
    window.addEventListener('pagehide', flush)
    return () => window.removeEventListener('pagehide', flush)
  }, [status, code, l.id])
  function visit(n: number) {
    if (busy || status !== 'Saved') return
    select(n)
    setTab(0)
    show(null)
    expand(false)
    report(null)
    collapse(false)
    window.scrollTo(0, 0)
  }
  async function execute(mode: Mode) {
    if (busy) return
    const rev = revision.current
    working(mode)
    report(null)
    collapse(false)
    try {
      await queue.current
      const r = await api<Result>('levels/' + l.id + '/' + mode, code)
      if (mode === 'test' && r.ok) complete((prev) => new Set(prev).add(l.id))
      if (rev === revision.current) {
        setStatus('Saved')
        report({ ...r, mode })
      }
    } catch (e) {
      if (rev === revision.current) report({ mode, error: (e as Error).message })
    } finally {
      working(null)
    }
  }
  const victory = result?.mode === 'test' && result.ok
  const close = () => show(null)
  return (
    <>
      <header>
        <div className="wrap flex items-center justify-between">
          <div className="flex items-center brandGroup">
            <div className="brand">
              <Art portrait />
              <span>
                Gopher <em>Quest</em>
              </span>
            </div>
            <i className="divider" />
            <button className="levels" onClick={() => show('levels')}>
              <List />
              Levels
              <ChevronDown size={15} />
            </button>
          </div>
          <div className="flex items-center player">
            <div className="xp">
              <div className="flex items-center gap-2">
                <Star />
                <strong>Level {base + 1}</strong>
              </div>
              <div className="meter">
                <span style={{ width: (xp % 200) / 2 + '%' }} />
              </div>
              <small>{xp % 200} / 200 XP</small>
            </div>
            <i className="divider" />
            <button
              className="icon help"
              title="How to play"
              aria-label="How to play"
              onClick={() => show('help')}
            >
              <CircleHelp />
            </button>
            <button
              className="icon settings"
              title="Settings"
              aria-label="Settings"
              onClick={() => show('settings')}
            >
              <Settings />
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <section className="banner">
          <Art />
          <div className="intro">
            <div className="eyebrow">
              <Flag size={16} fill="currentColor" /> World 1 <span>/</span> Level{' '}
              {String(index + 1).padStart(2, '0')}
            </div>
            <div className="flex items-center gap-4">
              <h1>{l.title}</h1>
              <div className="reward">
                {done.has(l.id) ? <Check /> : <Zap fill="currentColor" />}
                {done.has(l.id) ? 'Cleared' : '+' + l.xp + ' XP'}
              </div>
            </div>
            <p>{l.story}</p>
          </div>
        </section>
        <div className="workspace">
          <Lesson key={l.id} l={l} tab={tab} setTab={setTab} />
          <section className={'panel studio ' + (expanded ? 'expanded' : '')}>
            <div className="editorHeader flex items-center justify-between">
              <div className="filename">
                <span className="goMark">GO</span>main.go
              </div>
              <div className="flex items-center gap-2">
                <small className={'save ' + (status === 'Save failed' ? 'bad' : '')}>
                  {status === 'Saved' ? (
                    <CloudCheck />
                  ) : status === 'Saving…' ? (
                    <LoaderCircle className="animate-spin" />
                  ) : null}
                  {status}
                </small>
                <i className="divider" />
                <button
                  className="icon"
                  aria-label="Reset code"
                  title="Reset code"
                  onClick={() => show('reset')}
                >
                  <RotateCcw />
                </button>
                <button
                  className="icon"
                  aria-label={expanded ? 'Exit fullscreen' : 'Expand editor'}
                  title={expanded ? 'Exit fullscreen' : 'Expand editor'}
                  onClick={() => expand(!expanded)}
                >
                  {expanded ? <Minimize /> : <Maximize />}
                </button>
              </div>
            </div>
            <div className="editorWrap">
              <Suspense fallback={<div className="loading">Loading editor…</div>}>
                <Editor key={l.id} code={code} size={size} change={change} execute={execute} />
              </Suspense>
            </div>
            <div className="consoleBar flex items-center justify-between">
              <button
                className="consoleSwitch"
                onClick={() => collapse(!collapsed)}
                aria-expanded={!collapsed}
              >
                <Terminal />
                Console
                <ChevronDown className={collapsed ? 'rotate-180' : ''} />
              </button>
              <button
                className="icon"
                aria-label="Clear console"
                title="Clear console"
                onClick={() => report(null)}
              >
                <Trash2 />
              </button>
            </div>
            {!collapsed && (
              <div className="console" aria-live="polite" key={busy ?? result?.mode ?? 'empty'}>
                {busy ? (
                  <span className="flex gap-2 items-center">
                    <LoaderCircle className="animate-spin" />
                    {busy === 'run' ? 'Running your code…' : 'Checking hidden tests…'}
                  </span>
                ) : !result ? (
                  <span className="empty">Run your code to see the output here.</span>
                ) : result.error ? (
                  <p className="bad">{result.error}</p>
                ) : (
                  <>
                    {result.mode === 'test' && (
                      <b className={victory ? 'good' : 'bad'}>
                        {victory
                          ? 'All tests passed! ' + (result.xp ? '+' + result.xp + ' XP' : '')
                          : result.total
                            ? result.passed + ' of ' + result.total + ' tests passed'
                            : 'Tests stopped'}
                      </b>
                    )}
                    {result.explanation && <p className="bad">{result.explanation}</p>}
                    {result.output ? (
                      <pre>{result.output}</pre>
                    ) : (
                      result.mode === 'run' && (
                        <p>{result.ok ? 'Finished with no output.' : 'Program stopped.'}</p>
                      )
                    )}
                    {victory && index === levels.length - 1 && (
                      <p className="good">World 1 complete! You earned {xp} XP.</p>
                    )}
                  </>
                )}
              </div>
            )}
            <div className="actions">
              <span className="keyHint">
                <kbd>{/Mac/.test(navigator.platform) ? '⌘' : 'Ctrl'}</kbd> + <kbd>Enter</kbd> to run
              </span>
              <button
                className="secondary"
                title="Ctrl + Enter"
                disabled={!!busy}
                onClick={() => execute('run')}
              >
                <Play size={16} fill="currentColor" />
                Run code
              </button>
              {victory ? (
                <button
                  className="primary"
                  disabled={status !== 'Saved'}
                  onClick={() => (index < levels.length - 1 ? visit(index + 1) : show('levels'))}
                >
                  {index < levels.length - 1 ? 'Next level' : 'View levels'}
                  <ArrowRight />
                </button>
              ) : (
                <button
                  className="primary"
                  title="Ctrl + Shift + Enter"
                  disabled={!!busy}
                  onClick={() => execute('test')}
                >
                  <FlaskConical />
                  Run tests
                </button>
              )}
            </div>
          </section>
        </div>
      </main>
      {modal === 'levels' && (
        <Modal title="World 1 · Go basics" close={close}>
          <p className="mb-4">
            {done.size} of {levels.length} levels complete · {xp} XP earned
          </p>
          {levels.map((v, n) => (
            <button
              className={'levelRow ' + (index === n ? 'active' : '')}
              disabled={!!busy || status !== 'Saved' || (n > 0 && !done.has(levels[n - 1].id))}
              key={v.id}
              onClick={() => visit(n)}
            >
              <span>{String(n + 1).padStart(2, '0')}</span>
              {v.title}
              <span className="ml-auto">{v.xp} XP</span>
              {done.has(v.id) ? (
                <CircleCheck className="good" />
              ) : n > 0 && !done.has(levels[n - 1].id) ? (
                <LockKeyhole />
              ) : (
                <ChevronRight />
              )}
            </button>
          ))}
          {done.size === levels.length && (
            <p className="flex gap-2 good mt-4">
              <Trophy />
              World 1 complete!
            </p>
          )}
        </Modal>
      )}
      {modal === 'help' && (
        <Modal title="How to play" close={close}>
          <div className="space-y-4">
            <p>
              Start with Learn, predict the output in Warm-up, then open Task for the mission
              instructions.
            </p>
            <p>
              Write Go in main.go. Run code prints your program’s output. Run tests checks the
              mission and unlocks the next level when all checks pass.
            </p>
            <p>
              Each mission awards XP once. Every 200 XP raises your player level. Attempts are
              unlimited.
            </p>
            <p>
              {browserMode
                ? 'Your drafts and progress stay in this browser. Clearing site data erases them. Go runs locally in a WebAssembly sandbox with fmt printing and formatting functions for World 1.'
                : 'Your drafts and progress are saved on the server and linked to this browser’s cookie.'}
            </p>
          </div>
        </Modal>
      )}
      {modal === 'settings' && (
        <Modal title="Editor settings" close={close}>
          <div className="flex gap-3 items-center">
            <span className="mr-auto">Font size</span>
            <button
              className="icon"
              aria-label="Decrease font size"
              disabled={size <= 12}
              onClick={() => {
                font(size - 1)
                localStorage.setItem('font', String(size - 1))
              }}
            >
              <Minus />
            </button>
            {size}px
            <button
              className="icon"
              aria-label="Increase font size"
              disabled={size >= 22}
              onClick={() => {
                font(size + 1)
                localStorage.setItem('font', String(size + 1))
              }}
            >
              <Plus />
            </button>
          </div>
        </Modal>
      )}
      {modal === 'reset' && (
        <Modal title="Restore starter code?" close={close}>
          <p>This replaces your current draft. Your XP and unlocked levels stay safe.</p>
          <div className="flex gap-3 mt-6 justify-end">
            <button className="secondary" onClick={close}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={() => {
                change(l.starter)
                close()
              }}
            >
              Reset code
            </button>
          </div>
        </Modal>
      )}
    </>
  )
}

const root = createRoot(document.getElementById('root')!)
root.render(<div className="loading">Loading Gopher Quest…</div>)
api<Game>('game')
  .then((initial) => root.render(<App initial={initial} />))
  .catch((e) =>
    root.render(
      <div className="loading flex-col gap-4">
        {e.message}
        <button className="primary" onClick={() => location.reload()}>
          Reconnect
        </button>
      </div>,
    ),
  )
