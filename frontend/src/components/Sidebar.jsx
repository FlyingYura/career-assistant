import { useRef, useState } from 'react'
import * as api from '../api'

function VacancyCard({ vacancy, onLoad }) {
  const [source, setSource] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = async () => {
    if (!source.trim() || loading) return
    setLoading(true)
    setError('')
    try {
      await onLoad(source)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  const must = vacancy?.requirements.filter((r) => r.kind === 'must') || []
  const nice = vacancy?.requirements.filter((r) => r.kind !== 'must') || []
  return (
    <section className="card">
      <h2>Vacancy</h2>
      <textarea
        rows={3}
        value={source}
        onChange={(e) => setSource(e.target.value)}
        placeholder="Paste a LinkedIn / DOU / Djinni / Work.ua link, or the full vacancy text"
      />
      <div className="row" style={{ marginTop: 8 }}>
        <button className="btn" disabled={loading || !source.trim()} onClick={load}>Load vacancy</button>
        {loading && <span className="muted small">Loading (can take up to a minute on a local model)...</span>}
      </div>
      {error && <div className="err">{error}</div>}
      {vacancy && (
        <div style={{ marginTop: 10 }}>
          <div className="vtitle">{vacancy.title || 'Vacancy'}</div>
          <div className="muted small">{[vacancy.company, vacancy.source_type, vacancy.location].filter(Boolean).join(' · ')}</div>
          {vacancy.extraction === 'keywords-only' && (
            <div className="small" style={{ color: 'var(--warn)' }}>
              Requirements found by keyword scan only (the model returned no valid JSON).
            </div>
          )}
          <div className="chips">
            {must.map((r) => <span key={r.skill} className="chip must" title={r.text}>{r.skill}</span>)}
            {nice.map((r) => <span key={r.skill} className="chip" title={r.text}>{r.skill}</span>)}
          </div>
        </div>
      )}
    </section>
  )
}

const LABEL = { match: 'Match', partial: 'Partial', missing: 'Missing' }

function GapCard({ report }) {
  if (!report) return null
  const color = report.score >= 70 ? 'var(--good)' : report.score >= 40 ? 'var(--warn)' : 'var(--bad)'
  return (
    <section className="card">
      <h2>Skill gap</h2>
      <div className="score">
        <b style={{ color }}>{report.score}%</b>
        <div className="bar"><i style={{ width: `${report.score}%`, background: color }} /></div>
      </div>
      <div className="gap">
        {report.items.map((it) => (
          <div className="gitem" key={it.id}>
            <span className={`badge ${it.verdict}`}>{LABEL[it.verdict]}</span>
            <span>
              <b>{it.skill}</b> <span className="muted">{it.kind === 'must' ? 'must' : 'nice'}</span>
              {(it.evidence || it.reason) && (
                <span className="ev">
                  {it.evidence ? it.evidence.slice(0, 120) + (it.source ? ` (${it.source})` : '') : it.reason}
                </span>
              )}
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

function LettersCard({ letters, onView }) {
  if (!letters.length) return null
  return (
    <section className="card">
      <h2>Cover letters</h2>
      <div className="list">
        {[...letters].reverse().map((l) => (
          <div className="li" key={l.filename}>
            <span className="name" title={l.filename}>
              {(l.company ? `${l.company} - ` : '') + l.title}
              {l.warnings?.length ? ' ⚠' : ''}
            </span>
            <span className="row">
              <button className="lnk" onClick={() => onView(l.filename)}>View</button>
              <a className="lnk" href={api.letterDownloadUrl(l.filename)}>Download</a>
            </span>
          </div>
        ))}
      </div>
    </section>
  )
}

const TYPE = { roadmap: 'Roadmap', docs: 'Docs', tutorial: 'Tutorial', course: 'Course', interactive: 'Practice',
  article: 'Article', repo: 'GitHub', video: 'Video', search: 'Search' }

function LearningCard({ plan }) {
  if (!plan || !plan.length) return null
  return (
    <section className="card">
      <h2>Learning plan</h2>
      <div className="list" style={{ gap: 12 }}>
        {plan.map((item) => (
          <div key={item.topic}>
            <div className="vtitle">{item.topic}</div>
            <div className="muted small" style={{ marginBottom: 4 }}>{item.reasons.join('; ')}</div>
            {item.resources.map((r) => (
              <div className="small" key={r.url} style={{ display: 'flex', gap: 6, alignItems: 'baseline' }}>
                <span className="tag" style={{ flex: 'none' }}>{TYPE[r.type] || r.type}</span>
                <a className="lnk" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
              </div>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

function InterviewCard({ interview }) {
  if (!interview.asked) return null
  const scores = interview.scores
  const avg = scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1) : '-'
  return (
    <section className="card">
      <h2>Mock interview</h2>
      <div className="small">
        Questions asked: <b>{interview.asked}</b> · Answers scored: <b>{scores.length}</b> · Average: <b>{avg}/10</b>
        {interview.current_question && <div className="muted" style={{ marginTop: 6 }}>Current: {interview.current_question}</div>}
      </div>
    </section>
  )
}

function KbCard({ kb, onChange }) {
  const fileInput = useRef(null)
  const [kind, setKind] = useState('candidate')
  const [note, setNote] = useState('')
  const [gh, setGh] = useState('')

  const run = async (label, fn) => {
    setNote(label)
    try {
      onChange(await fn())
      setNote('')
    } catch (e) {
      setNote(e.message)
    }
  }
  const pick = (k) => {
    setKind(k)
    fileInput.current?.click()
  }

  return (
    <section className="card">
      <h2>Knowledge base</h2>
      <div className="list">
        {kb ? Object.entries(kb.files).flatMap(([folder, files]) =>
          files.map((f) => (
            <div className="li" key={`${folder}/${f.name}`}>
              <span className="name" title={`${folder}/${f.name}`}>
                <span className="tag">{folder === 'candidate' ? 'you' : 'Q&A'}</span> {f.name}
              </span>
              <button className="x" title="Delete" onClick={() => {
                if (confirm('Delete this file from the knowledge base?')) run('Re-indexing...', () => api.deleteKbFile(folder, f.name))
              }}>×</button>
            </div>
          ))) : <span className="muted small">Backend not reachable.</span>}
      </div>
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn ghost small" onClick={() => pick('candidate')}>+ My document</button>
        <button className="btn ghost small" onClick={() => pick('interview')}>+ Interview Q&amp;A</button>
        <button className="btn ghost small" onClick={() => run('Re-indexing...', api.reindexKb)}>Re-index</button>
      </div>
      <div className="row" style={{ marginTop: 10, flexWrap: 'nowrap' }}>
        <input
          type="text"
          value={gh}
          onChange={(e) => setGh(e.target.value)}
          placeholder="GitHub username or link (empty = from resume)"
        />
        <button
          className="btn ghost small"
          style={{ whiteSpace: 'nowrap' }}
          onClick={async () => {
            setNote('Importing README files from GitHub...')
            try {
              const res = await api.importGithub(gh)
              onChange(res)
              setNote(`Imported ${res.result.imported.length} repos from github.com/${res.result.username}`)
            } catch (e) {
              setNote(e.message)
            }
          }}
        >
          Import from GitHub
        </button>
      </div>
      <input
        ref={fileInput}
        type="file"
        accept=".md,.txt,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files[0]
          e.target.value = ''
          if (file) run('Indexing...', () => api.uploadKbFile(kind, file))
        }}
      />
      <div className="muted small" style={{ marginTop: 8 }}>
        {note || (kb && `${kb.chunks} chunks · embeddings: ${kb.embedding}${kb.embedding_note ? ' · ' + kb.embedding_note : ''}`)}
      </div>
    </section>
  )
}

export default function Sidebar({ appState, kb, onLoadVacancy, onViewLetter, onKbChange }) {
  return (
    <aside className="side">
      <div className="brand">
        <div className="logo">CC</div>
        <div>
          <h1>Career Copilot</h1>
          <small>RAG + ReAct, grounded in your real CV</small>
        </div>
      </div>
      <VacancyCard vacancy={appState.vacancy} onLoad={onLoadVacancy} />
      <GapCard report={appState.gap_report} />
      <LettersCard letters={appState.letters} onView={onViewLetter} />
      <LearningCard plan={appState.learning_plan} />
      <InterviewCard interview={appState.interview} />
      <KbCard kb={kb} onChange={onKbChange} />
    </aside>
  )
}
