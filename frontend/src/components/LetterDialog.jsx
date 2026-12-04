import { useEffect, useState } from 'react'
import * as api from '../api'

export default function LetterDialog({ filename, onClose }) {
  const [text, setText] = useState('Loading...')

  useEffect(() => {
    if (!filename) return
    setText('Loading...')
    api.getLetter(filename).then(setText).catch((e) => setText(e.message))
  }, [filename])

  if (!filename) return null
  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <strong>Cover letter</strong>
          <div className="row">
            <button className="btn ghost small" onClick={() => navigator.clipboard.writeText(text)}>Copy</button>
            <a className="btn ghost small" href={api.letterDownloadUrl(filename)} style={{ textDecoration: 'none' }}>Download</a>
            <button className="btn ghost small" onClick={onClose}>Close</button>
          </div>
        </div>
        <pre>{text}</pre>
      </div>
    </div>
  )
}
