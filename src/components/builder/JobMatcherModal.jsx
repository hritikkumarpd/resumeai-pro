import BuilderDialog from './BuilderDialog'
import React, { useState, useRef } from 'react'
import api, { resumeApi } from '../../lib/api'
import { evidenceFromResume, applyRanking } from '../../../server/lib/tailor.mjs'

export default function JobMatcherModal({ jdText, setJdText, analysis, resume, resumeTitle, font, accent, template, onClose, isLight }) {
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const [savedId, setSavedId] = useState('')
  const lock = useRef(false)
  const { matchRate, matchedKeywords, missingKeywords } = analysis
  const run = async () => {
    if (lock.current || !confirmed) return
    lock.current = true
    setBusy(true); setError(''); setPreview(null); setSavedId('')
    try {
      const snapshot = structuredClone(resume)
      const facts = evidenceFromResume(snapshot)
      if (!facts.length) throw new Error('Fill your resume with real career details first.')
      const {data} = await api.post('/ai/tailor', {jd: jdText, facts, confirmed: true}, {timeout: 35000})
      setPreview({data: applyRanking(snapshot, data.rankedIds), source: snapshot, count: data.retrievedCount})
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Generation failed.')
    } finally { lock.current = false; setBusy(false) }
  }
  const save = async () => {
    if (lock.current || !preview || savedId) return
    lock.current = true
    setBusy(true); setError('')
    try {
      const {data} = await resumeApi.create({
        title: ((resumeTitle || 'Resume').slice(0, 230) + ' — JD tailored'),
        data: preview.data, template, font, accent_color: accent
      })
      if (!data?.id) throw new Error('No saved resume ID returned.')
      setSavedId(data.id)
    } catch (err) {
      setError(err.response?.data?.error || err.message || 'Could not save the copy.')
    } finally { lock.current = false; setBusy(false) }
  }
  const names = (list, field) => (list || []).map(item => typeof item === 'string' ? item : item?.[field]).filter(Boolean).join(' • ')
  return (
    <BuilderDialog label="Evidence-grounded job matcher" onClose={() => { if (!lock.current) onClose() }}>
      <div className="w-full max-w-3xl rounded-2xl p-6 border shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
        style={{background: isLight ? '#fff' : '#0e1136', color: isLight ? '#0f172a' : '#f8fafc'}}>
        <div className="flex justify-between items-center">
          <h3 className="text-lg font-bold">AI Job-Tailored Resume</h3>
          <button type="button" disabled={busy} onClick={onClose} aria-label="Close job matcher">Close</button>
        </div>
        <label className="block text-sm font-semibold">Job description
          <textarea className="form-input w-full mt-1 text-sm" rows={6} maxLength={12000} value={jdText} disabled={busy}
            onChange={e => {setJdText(e.target.value); setPreview(null); setSavedId(''); setError('')}} placeholder="Paste any job description (30–12000 characters)" />
        </label>
        {jdText.trim() && <div className="text-sm space-y-2">
          <p>Keyword alignment (heuristic): <strong>{matchRate}%</strong></p>
          <p>Matched: {matchedKeywords.join(', ') || 'None detected'}</p>
          <p>Missing / unconfirmed: {missingKeywords.join(', ') || 'None detected'}</p>
          <p className="text-xs opacity-80">Missing requirements are never automatically added as candidate skills.</p>
        </div>}
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={confirmed} disabled={busy} onChange={e => {setConfirmed(e.target.checked); setPreview(null); setSavedId('')}} />
          <span>I confirm the current resume contains my real career facts and consent to sending its career content and the JD to Groq for tailoring. Contact fields and photo are excluded; free-text fields may still contain personal information.</span>
        </label>
        <button type="button" className="btn-primary px-4 py-2 rounded-xl" disabled={busy || !confirmed || jdText.trim().length < 30} onClick={run}>
          {busy && !preview ? 'Analyzing evidence…' : 'Generate tailored resume'}
        </button>
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        {preview && <div className="border rounded-xl p-4 space-y-3 text-sm">
          <h4 className="font-bold">Review tailored copy</h4>
          <p>{preview.count} source evidence items considered. Strict mode reorders existing skills, projects, certifications and experience bullets; it does not invent or rewrite facts, and keeps your original summary, education and employment chronology.</p>
          <p><strong>Original skills:</strong> {names(preview.source.skills)}</p>
          <p><strong>Tailored skills:</strong> {names(preview.data.skills)}</p>
          <p><strong>Original projects:</strong> {names(preview.source.projects, 'name')}</p>
          <p><strong>Tailored projects:</strong> {names(preview.data.projects, 'name')}</p>
          <p><strong>Tailored certifications:</strong> {names(preview.data.certifications, 'name')}</p>
          {(preview.data.experience || []).map((entry,i) => <div key={i}><strong>{entry.role} — {entry.company}</strong><ul className="list-disc pl-5">{(entry.bullets || []).map((bullet,j) => <li key={j}>{bullet}</li>)}</ul></div>)}
          <p>Your original resume will not be overwritten. Your plan's saved-resume limit applies.</p>
          {savedId ? <a className="underline" href={'/builder?id=' + encodeURIComponent(savedId)}>Open saved tailored copy</a> :
            <button type="button" disabled={busy} onClick={save} className="btn-primary px-4 py-2 rounded-xl">{busy ? 'Saving…' : 'Approve and save as new resume'}</button>}
        </div>}
      </div>
    </BuilderDialog>
  )
}
