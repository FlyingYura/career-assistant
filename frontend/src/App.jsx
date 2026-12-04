import { useCallback, useEffect, useState } from 'react'
import * as api from './api'
import Chat from './components/Chat.jsx'
import LetterDialog from './components/LetterDialog.jsx'
import Sidebar from './components/Sidebar.jsx'

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)

const WELCOME = {
  id: 'welcome',
  role: 'bot',
  status: 'done',
  steps: [],
  text:
    "**Hi! I'm Career Copilot.** I answer only from your real documents, so I never invent experience.\n\n" +
    '1. Paste a vacancy link (LinkedIn, DOU, Djinni, Work.ua) or the vacancy text.\n' +
    '2. Ask me to check your skill gap, write a cover letter, or run a mock interview.\n\n' +
    'If a site blocks automatic reading, copy the vacancy text and paste it instead.',
}
const EMPTY_STATE = { vacancy: null, gap_report: null, letters: [], interview: { asked: 0, scores: [], current_question: null } }

function initialSession() {
  let id = localStorage.getItem('cc_session')
  if (!id) {
    id = 's' + uid()
    localStorage.setItem('cc_session', id)
  }
  return id
}

export default function App() {
  const [sessionId, setSessionId] = useState(initialSession)
  const [messages, setMessages] = useState([WELCOME])
  const [appState, setAppState] = useState(EMPTY_STATE)
  const [status, setStatus] = useState(null)
  const [kb, setKb] = useState(null)
  const [busy, setBusy] = useState(false)
  const [letter, setLetter] = useState(null)

  const refreshStatus = useCallback(() => api.getStatus().then(setStatus).catch(() => setStatus(null)), [])
  const refreshKb = useCallback(() => api.getKb().then(setKb).catch(() => setKb(null)), [])

  useEffect(() => {
    refreshStatus()
    refreshKb()
    const timer = setInterval(refreshStatus, 30000)
    return () => clearInterval(timer)
  }, [refreshStatus, refreshKb])

  useEffect(() => {
    api.getState(sessionId).then(setAppState).catch(() => {})
  }, [sessionId])

  const send = useCallback(async (raw) => {
    const text = raw.trim()
    if (!text || busy) return
    const botId = uid()
    setMessages((m) => [
      ...m,
      { id: uid(), role: 'user', text },
      { id: botId, role: 'bot', text: '', steps: [], progress: 'Thinking...', status: 'working' },
    ])
    setBusy(true)
    const patch = (fn) => setMessages((m) => m.map((x) => (x.id === botId ? fn(x) : x)))

    try {
      await api.streamChat(sessionId, text, (ev) => {
        if (ev.type === 'tool_call') {
          patch((x) => ({ ...x, steps: [...x.steps, { id: uid(), name: ev.name, args: ev.args, done: false }] }))
        } else if (ev.type === 'progress') {
          patch((x) => ({ ...x, progress: ev.text }))
        } else if (ev.type === 'tool_output') {
          patch((x) => {
            const steps = [...x.steps]
            for (let i = steps.length - 1; i >= 0; i--) {
              if (!steps[i].done && steps[i].name === ev.name) {
                steps[i] = { ...steps[i], done: true, output: ev.output, seconds: ev.seconds }
                break
              }
            }
            return { ...x, steps, progress: 'Thinking...' }
          })
        } else if (ev.type === 'final') {
          patch((x) => ({ ...x, text: ev.text || '(no answer)', status: 'done', progress: '' }))
          setAppState(ev.state)
        } else if (ev.type === 'error') {
          patch((x) => ({ ...x, text: ev.message, status: 'error', progress: '' }))
          if (ev.state) setAppState(ev.state)
        }
      })
    } catch (e) {
      patch((x) => ({ ...x, text: e.message, status: 'error', progress: '' }))
    } finally {
      patch((x) => (x.status === 'working' ? { ...x, status: 'error', text: x.text || 'The connection closed before an answer arrived.', progress: '' } : x))
      setBusy(false)
      refreshStatus()
    }
  }, [busy, sessionId, refreshStatus])

  const loadVacancy = async (source) => {
    const state = await api.loadVacancy(sessionId, source)
    setAppState(state)
    setMessages((m) => [
      ...m,
      { id: uid(), role: 'bot', status: 'done', steps: [],
        text: `Vacancy loaded: **${state.vacancy.title}**. Ask me to run the skill gap check, or press "Check my match".` },
    ])
  }

  const newChat = () => {
    const id = 's' + uid()
    localStorage.setItem('cc_session', id)
    setSessionId(id)
    setMessages([WELCOME])
    setAppState(EMPTY_STATE)
  }

  return (
    <div className="app">
      <Sidebar
        appState={appState}
        kb={kb}
        onLoadVacancy={loadVacancy}
        onViewLetter={setLetter}
        onKbChange={(next) => { setKb(next); refreshStatus() }}
      />
      <Chat messages={messages} busy={busy} status={status} onSend={send} onNewChat={newChat} />
      <LetterDialog filename={letter} onClose={() => setLetter(null)} />
    </div>
  )
}
