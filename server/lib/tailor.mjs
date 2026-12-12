// Extractive, source-bound tailoring. The model may rank IDs, never write resume facts.
const sections = ['skills', 'projects', 'certifications', 'education', 'experience'];
const fields = {
  projects: ['name', 'desc'],
  certifications: ['name', 'issuer', 'year'],
  education: ['school', 'degree', 'period', 'gpa'],
  experience: ['company', 'role', 'period'],
};
const text = value => typeof value === 'string' ? value.trim() : '';
export function evidenceFromResume(resume) {
  const facts = [];
  const add = (id, value) => { if (value) facts.push({ id, text: value }); };
  add('summary', text(resume.summary));
  for (const section of sections) {
    const entries = Array.isArray(resume[section]) ? resume[section] : [];
    entries.forEach((entry, i) => {
      const id = section + ':' + i;
      if (section === 'skills') return add(id, text(entry));
      if (!entry || typeof entry !== 'object') return;
      const context = fields[section].map(key => text(entry[key])).filter(Boolean).join(' | ');
      add(id, context);
      if (section === 'experience' && Array.isArray(entry.bullets)) {
        entry.bullets.forEach((bullet, j) => {
          if (text(bullet)) add(id + ':bullet:' + j, [context, text(bullet)].filter(Boolean).join(' | '));
        });
      }
    });
  }
  return facts;
}
const tokenize = value => (value.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#.]*/gu) || []).filter(word => word.length > 1);
export function retrieveEvidence(jd, facts, limit = 60) {
  const query = new Set(tokenize(jd));
  const docs = facts.map(fact => ({ fact, words: new Set(tokenize(fact.text)) }));
  const df = new Map();
  for (const { words } of docs) for (const word of words) if (query.has(word)) df.set(word, (df.get(word) || 0) + 1);
  return docs.map(({fact, words}, i) => {
    let score = 0;
    for (const word of words) if (query.has(word)) score += Math.log(1 + (docs.length + 1) / (1 + df.get(word)));
    return { fact, i, score };
  }).sort((a,b) => b.score - a.score || a.i - b.i).slice(0, limit).map(x => x.fact);
}
export function validateRanking(ids, allowed) {
  if (!Array.isArray(ids) || ids.length > allowed.length || new Set(ids).size !== ids.length) throw new Error('Invalid evidence ranking');
  const valid = new Set(allowed.map(f => f.id));
  if (ids.some(id => typeof id !== 'string' || !valid.has(id))) throw new Error('Unknown evidence ID');
  return ids;
}
export function applyRanking(resume, ids) {
  validateRanking(ids, evidenceFromResume(resume));
  const ranks = new Map(ids.map((id, i) => [id, i]));
  const order = (items, prefix) => (Array.isArray(items) ? items : []).map((value, i) => ({
    value, i, rank: ranks.get(prefix + i) ?? Infinity
  })).sort((a,b) => (a.rank === b.rank ? a.i - b.i : a.rank - b.rank)).map(x => x.value);
  const result = { ...resume };
  // Keep every original fact and preserve education/employment chronology.
  for (const section of ['skills', 'projects', 'certifications']) result[section] = order(resume[section], section + ':');
  result.experience = (resume.experience || []).map((entry, i) => ({
    ...entry,
    ...(Array.isArray(entry.bullets) ? { bullets: order(entry.bullets, 'experience:' + i + ':bullet:') } : {}),
  }));
  return result;
}
