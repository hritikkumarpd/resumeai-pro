const router = require('express').Router()
const { supabaseAdmin } = require('../lib/supabase')
const { requireAuth } = require('../middleware/requireAuth')
const { isPaidPlan } = require('../config/plans')

const FREE_PLAN_LIMIT = 3  // max resumes on free plan

function validateResumePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Invalid resume payload.'
  for (const field of ['title', 'template', 'font']) {
    if (body[field] !== undefined && (typeof body[field] !== 'string' || !body[field].trim() || body[field].length > 250)) return `Invalid ${field}.`
  }
  if (body.accent_color !== undefined && (typeof body.accent_color !== 'string' || !/^#[0-9a-f]{6}$/i.test(body.accent_color))) return 'Invalid accent color.'
  if (body.data !== undefined && (!body.data || typeof body.data !== 'object' || Array.isArray(body.data))) return 'Invalid resume data.'
  if (body.ats_score != null && (!Number.isInteger(body.ats_score) || body.ats_score < 0 || body.ats_score > 100)) return 'Invalid ATS score.'
  return null
}


/* ── GET /api/resumes ───────────────────────────────────────── */
router.get('/', requireAuth, async (req, res) => {
  const { data, error } = await supabaseAdmin
    .from('resumes')
    .select('id, title, template, accent_color, ats_score, created_at, updated_at')
    .eq('user_id', req.user.id)
    .order('updated_at', { ascending: false })

  if (error) {
    console.error('Resume database operation failed:', error)
    return res.status(500).json({ error: 'Unable to complete resume operation.' })
  }
  res.json(data)
})

/* ── POST /api/resumes ──────────────────────────────────────── */
router.post('/', requireAuth, async (req, res) => {
  const validationError = validateResumePayload(req.body)
  if (validationError) return res.status(400).json({ error: validationError })
  // Enforce free plan limit
  if (!isPaidPlan(req.profile?.plan)) {
    const { count, error: countErr } = await supabaseAdmin
      .from('resumes')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', req.user.id)

    // Fail closed: if the count can't be determined, don't let the limit be silently bypassed.
    if (countErr || typeof count !== 'number') {
      return res.status(503).json({ error: 'Unable to verify your plan limits right now. Please try again.' })
    }

    if (count >= FREE_PLAN_LIMIT) {
      return res.status(403).json({
        error: `Free plan allows up to ${FREE_PLAN_LIMIT} resumes. Upgrade to Pro for unlimited resumes.`,
        upgrade_url: `${(process.env.FRONTEND_URL || 'https://dailyresumeai.online').replace(/\/+$/, '')}/pricing`,
      })
    }
  }

  const { title, data, template, accent_color, font, ats_score } = req.body
  if (!title) return res.status(400).json({ error: 'Resume title is required.' })

  const { data: resume, error } = await supabaseAdmin
    .from('resumes')
    .insert({
      user_id:      req.user.id,
      title:        title.trim(),
      data:         data  || {},
      template:     template    || "Classic ATS (Jake's / Overleaf)",
      accent_color: accent_color || '#000000',
      font:         font || 'Times New Roman',
      ats_score:    ats_score ?? null,
    })
    .select()
    .single()

  if (error) {
    console.error('Resume database operation failed:', error)
    return res.status(500).json({ error: 'Unable to complete resume operation.' })
  }

  // Update resume count in profile
  try {
    await supabaseAdmin.rpc('increment_resume_count', { user_id: req.user.id })
  } catch (err) {
    // Resume persistence must not fail because the optional profile counter update failed.
    console.warn('Could not increment resume count:', err?.message)
  }

  res.status(201).json(resume)
})

/* ── GET /api/resumes/:id ───────────────────────────────────── */
router.get('/:id', requireAuth, async (req, res) => {
  const { data, error } = await supabaseAdmin
    .from('resumes')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)  // ensure ownership
    .single()

  if (error || !data) {
    return res.status(404).json({ error: 'Resume not found.' })
  }
  res.json(data)
})

/* ── PUT /api/resumes/:id ───────────────────────────────────── */
router.put('/:id', requireAuth, async (req, res) => {
  const validationError = validateResumePayload(req.body)
  if (validationError) return res.status(400).json({ error: validationError })
  const { title, data, template, accent_color, font, ats_score } = req.body

  // Verify ownership
  const { data: existing } = await supabaseAdmin
    .from('resumes')
    .select('id')
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)
    .single()

  if (!existing) return res.status(404).json({ error: 'Resume not found.' })

  const updates = { updated_at: new Date().toISOString() }
  if (title        !== undefined) updates.title        = title.trim()
  if (data         !== undefined) updates.data         = data
  if (template     !== undefined) updates.template     = template
  if (accent_color !== undefined) updates.accent_color = accent_color
  if (font         !== undefined) updates.font         = font
  if (ats_score    !== undefined) updates.ats_score    = ats_score

  const { data: updated, error } = await supabaseAdmin
    .from('resumes')
    .update(updates)
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)
    .select()
    .single()

  if (error) {
    console.error('Resume database operation failed:', error)
    return res.status(500).json({ error: 'Unable to complete resume operation.' })
  }
  res.json(updated)
})

/* ── DELETE /api/resumes/:id ────────────────────────────────── */
router.delete('/:id', requireAuth, async (req, res) => {
  const { data: deleted, error } = await supabaseAdmin
    .from('resumes')
    .delete()
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)
    .select('id')

  if (error) return res.status(500).json({ error: 'Unable to delete resume.' })
  if (!deleted?.length) return res.status(404).json({ error: 'Resume not found.' })

  // Decrement resume count in profile
  try {
    await supabaseAdmin.rpc('decrement_resume_count', { user_id: req.user.id })
  } catch (err) {
    // Deletion is complete; do not turn a counter-maintenance issue into an API failure.
    console.warn('Could not decrement resume count:', err?.message)
  }

  res.json({ message: 'Resume deleted successfully.' })
})

/* ── POST /api/resumes/:id/duplicate ───────────────────────── */
router.post('/:id/duplicate', requireAuth, async (req, res) => {
  // Enforce free plan limit on duplicate
  if (!isPaidPlan(req.profile?.plan)) {
    const { count, error: countErr } = await supabaseAdmin
      .from('resumes')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', req.user.id)

    // Fail closed: if the count can't be determined, don't let the limit be silently bypassed.
    if (countErr || typeof count !== 'number') {
      return res.status(503).json({ error: 'Unable to verify your plan limits right now. Please try again.' })
    }

    if (count >= FREE_PLAN_LIMIT) {
      return res.status(403).json({
        error: `Free plan allows up to ${FREE_PLAN_LIMIT} resumes. Upgrade to Pro for unlimited resumes.`,
        upgrade_url: `${(process.env.FRONTEND_URL || 'https://dailyresumeai.online').replace(/\/+$/, '')}/pricing`,
      })
    }
  }

  const { data: original, error: fetchErr } = await supabaseAdmin
    .from('resumes')
    .select('*')
    .eq('id', req.params.id)
    .eq('user_id', req.user.id)
    .single()

  if (fetchErr || !original) return res.status(404).json({ error: 'Resume not found.' })

  const { data: copy, error } = await supabaseAdmin
    .from('resumes')
    .insert({
      user_id:      req.user.id,
      title:        `${original.title} (Copy)`,
      data:         original.data,
      template:     original.template,
      accent_color: original.accent_color,
      font:         original.font,
      ats_score:    original.ats_score ?? null,
    })
    .select()
    .single()

  if (error) {
    console.error('Resume database operation failed:', error)
    return res.status(500).json({ error: 'Unable to complete resume operation.' })
  }

  // Increment resume count
  try {
    await supabaseAdmin.rpc('increment_resume_count', { user_id: req.user.id })
  } catch (err) {
    // Resume persistence must not fail because the optional profile counter update failed.
    console.warn('Could not increment resume count:', err?.message)
  }

  res.status(201).json(copy)
})

module.exports = router
