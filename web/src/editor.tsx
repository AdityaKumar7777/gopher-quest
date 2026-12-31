import { useEffect, useRef } from 'react'
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api'
import 'monaco-editor/esm/vs/basic-languages/go/go.contribution'
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'

self.MonacoEnvironment = { getWorker: () => new EditorWorker() }
monaco.editor.defineTheme('camp', {
  base: 'vs-dark',
  inherit: true,
  colors: {
    'editor.background': '#101520',
    'editor.foreground': '#e7edfc',
    'editorLineNumber.foreground': '#64728e',
    'editorLineNumber.activeForeground': '#c1cce4',
    'editor.lineHighlightBackground': '#161e2c',
    'editorCursor.foreground': '#55ebbf',
    'editor.selectionBackground': '#345476',
    'editorIndentGuide.background1': '#293346',
  },
  rules: [
    { token: 'keyword', foreground: 'c89aff' },
    { token: 'string', foreground: '96dfa1' },
    { token: 'comment', foreground: '8295b1', fontStyle: 'italic' },
    { token: 'number', foreground: 'ffbe7d' },
    { token: 'delimiter', foreground: 'b9ceed' },
    { token: 'identifier', foreground: '82d9ff' },
  ],
})

export default function Editor(props: {
  code: string
  size: number
  change: (s: string) => void
  execute: (mode: 'run' | 'test') => void
}) {
  const node = useRef<HTMLDivElement>(null)
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null)
  const latest = useRef(props)
  latest.current = props
  useEffect(() => {
    const e = monaco.editor.create(node.current!, {
      language: 'go',
      theme: 'camp',
      value: props.code,
      fontFamily: '"JetBrains Mono Variable",monospace',
      fontSize: props.size,
      lineHeight: 1.75,
      automaticLayout: true,
      ariaLabel: 'Go code editor',
      minimap: { enabled: false },
      lineNumbersMinChars: 3,
      lineDecorationsWidth: 21,
      padding: { top: 16, bottom: 12 },
      scrollBeyondLastLine: false,
      renderLineHighlight: 'none',
      tabSize: 4,
      insertSpaces: false,
      detectIndentation: false,
      wordWrap: 'on',
      scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8 },
      contextmenu: true,
      folding: false,
      overviewRulerLanes: 0,
      hideCursorInOverviewRuler: true,
      overviewRulerBorder: false,
      stickyScroll: { enabled: false },
      bracketPairColorization: { enabled: false },
      renderWhitespace: 'none',
      quickSuggestions: false,
    })
    editor.current = e
    e.onDidChangeModelContent(() => latest.current.change(e.getValue()))
    e.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => latest.current.execute('run'))
    e.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () =>
      latest.current.execute('test'),
    )
    document.fonts.ready.then(() => monaco.editor.remeasureFonts())
    return () => {
      const model = e.getModel()
      e.dispose()
      model?.dispose()
      editor.current = null
    }
  }, [])
  useEffect(() => {
    editor.current?.updateOptions({ fontSize: props.size })
  }, [props.size])
  useEffect(() => {
    if (editor.current?.getValue() !== props.code) editor.current?.setValue(props.code)
  }, [props.code])
  return <div className="absolute inset-0" ref={node} />
}
