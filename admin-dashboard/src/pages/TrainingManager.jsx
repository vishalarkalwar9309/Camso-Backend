import React, { useEffect, useState } from 'react';
import { api } from '../api/client';

const base = '/admin/training/modules';
const input = 'block w-full mt-1 px-3 py-2 border rounded-lg bg-white';
const primary = 'rounded-lg px-4 py-2 bg-[#0055b8] text-white font-semibold disabled:opacity-50';
const secondary = 'rounded-lg border px-3 py-2 bg-white font-semibold disabled:opacity-50';
const panel = 'bg-white border rounded-xl p-5 space-y-3';
const roles = { DEALER: 'Dealer', DISTRIBUTOR: 'Distributor', OEM_PARTNER: 'OEM partner', EMPLOYEE: 'Employee' };
const blank = {
  title: '', description: '', allowed_roles: [], sort_order: 0, lessons: [], questions: [],
  passing_percent: null, allow_retry: null, certification_enabled: false, certificate_title: '',
};

function payload(draft) {
  const pick = (item, keys) => Object.fromEntries(keys.map(k => [k, item[k]]));
  return {
    ...pick(draft, [...Object.keys(blank), 'revision', 'translations']),
    lessons: draft.lessons.map((item, sort_order) => ({
      ...pick(item, ['id', 'title', 'content', 'document_id', 'is_required', 'is_published', 'translations']),
      sort_order,
    })),
    questions: draft.questions.map((item, sort_order) => ({
      ...pick(item, ['id', 'prompt', 'options', 'correct_indices', 'translations']), sort_order,
    })),
  };
}

function ItemControls({ index, rows, replace }) {
  function move(step) {
    const copy = [...rows];
    copy.splice(index + step, 0, ...copy.splice(index, 1));
    replace(copy);
  }
  return <div className="flex gap-3 text-xs">
    <button type="button" disabled={!index} onClick={() => move(-1)}>Move up</button>
    <button type="button" disabled={index === rows.length - 1} onClick={() => move(1)}>Move down</button>
    <button type="button" className="text-red-700" onClick={() => replace(rows.filter((_, i) => i !== index))}>Remove</button>
  </div>;
}

function Localized({ item, lang, fields, change }) {
  if (!lang) return null;
  function update(key, value) {
    const translations = { ...item.translations };
    const entry = { ...translations[lang] };
    if (value) entry[key] = key === 'options' ? value.split('\n') : value;
    else delete entry[key];
    if (Object.keys(entry).length) translations[lang] = entry;
    else delete translations[lang];
    change({ translations });
  }
  return <div className="bg-blue-50 p-3 rounded-lg space-y-2">
    {fields.map(key => {
      const value = item.translations?.[lang]?.[key];
      return <label className="block" key={key}>{lang} · {key}{key === 'options' && ' (one per line in original order)'}
        <textarea className={input} value={Array.isArray(value) ? value.join('\n') : value || ''}
          onChange={e => update(key, e.target.value)} />
      </label>;
    })}
  </div>;
}

export default function TrainingManager() {
  const [rows, setRows] = useState([]);
  const [languages, setLanguages] = useState([]);
  const [lang, setLang] = useState('');
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  function edit(data) {
    setDraft({ ...draft, ...data });
    setDirty(true);
    setNotice('');
  }
  function child(key, index, patch) {
    edit({ [key]: draft[key].map((item, i) => i === index ? { ...item, ...patch } : item) });
  }
  function select(item) {
    setDraft(item);
    setDirty(false);
    setError('');
    setNotice('');
  }
  async function run(work) {
    setBusy(true);
    setError('');
    setNotice('');
    try { await work(); }
    catch (err) { setError(err.message || 'Training request failed.'); }
    finally { setBusy(false); }
  }
  async function refresh() { setRows((await api.get(base)).data); }
  function load() {
    run(async () => {
      await refresh();
      setLanguages((await api.get('/admin/languages')).data);
    });
  }
  useEffect(() => { load(); }, []);

  const path = base + '/' + draft?.id;
  function save() {
    run(async () => {
      const data = payload(draft);
      const result = draft.id ? await api.put(path, data) : await api.post(base, data);
      select(result.data);
      setNotice('Draft saved.');
      await refresh();
    });
  }
  function publish() {
    run(async () => {
      const result = await api.patch(path, { revision: draft.revision, is_published: !draft.is_published });
      select({ ...draft, ...result.data });
      setNotice(result.data.is_published ? 'Module published.' : 'Module unpublished.');
      await refresh();
    });
  }
  function video(event, lesson) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) return setError('Video must be 50 MB or smaller.');
    run(async () => {
      const form = new FormData();
      form.append('file', file);
      select((await api.upload(path + '/lessons/' + lesson.id + '/video', form)).data);
      setNotice('Private video uploaded. Module returned to draft.');
      await refresh();
    });
  }
  function archive() {
    if (!window.confirm('Archive this module and remove learner access?')) return;
    run(async () => { await api.delete(path); select(null); await refresh(); });
  }

  return <div className="text-sm text-slate-800 space-y-4">
    <div className="flex flex-wrap gap-3 items-center">
      <button className={primary} disabled={busy || dirty} onClick={() => select(blank)}>New module</button>
      <button className={secondary} disabled={busy} onClick={load}>Refresh list</button>
      <label>Translation language
        <select className={input} value={lang} onChange={e => setLang(e.target.value)}>
          <option value="">Base content</option>
          {languages.map(l => <option value={l.code} key={l.code}>{l.name} ({l.code})</option>)}
        </select>
      </label>
    </div>
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {(busy || notice) && <p role="status" className="text-blue-800">{busy ? 'Working…' : notice}</p>}
    <div className="grid lg:grid-cols-3 gap-5 items-start">
      <section className="rounded-xl border bg-white divide-y">
        {!rows.length && !busy && !error && <p className="p-5">No training modules yet.</p>}
        {rows.map(item => <button key={item.id} disabled={busy || dirty}
          className="block w-full text-left p-4 hover:bg-blue-50 aria-pressed:bg-blue-50"
          aria-pressed={draft?.id === item.id} onClick={() => run(async () => select((await api.get(base + '/' + item.id)).data))}>
          <strong>{item.title}</strong>
          <span className="block text-slate-600 text-xs mt-1">{item.is_published ? 'Published' : 'Draft'} · {item._count.submissions} submissions · {item._count.certifications} certificates</span>
        </button>)}
      </section>
      {draft && <fieldset disabled={busy} className="space-y-5 lg:col-span-2 min-w-0">
        <div className={panel}>
          <div className="flex justify-between">
            <strong>{draft.id ? 'Revision ' + draft.revision : 'New module'}</strong>
            <button onClick={() => select(null)}>{dirty ? 'Discard edits' : 'Close'}</button>
          </div>
          {draft.id && <p className="text-amber-800">Saving or uploading a video starts a draft revision with fresh learner progress. Prior results are retained.</p>}
          <label className="block">Module title<input className={input} maxLength={200} value={draft.title} onChange={e => edit({ title: e.target.value })} /></label>
          <label className="block">Description<textarea className={input} value={draft.description || ''} onChange={e => edit({ description: e.target.value })} /></label>
          <label className="block">Module order<input className={input} type="number" min="0" value={draft.sort_order} onChange={e => edit({ sort_order: Number(e.target.value) })} /></label>
          <div className="flex flex-wrap gap-3">{Object.entries(roles).map(([role, label]) => <label key={role}>
            <input type="checkbox" checked={draft.allowed_roles.includes(role)} onChange={e => edit({ allowed_roles: e.target.checked
              ? [...draft.allowed_roles, role] : draft.allowed_roles.filter(r => r !== role) })} /> {label}
          </label>)}</div>
          <Localized lang={lang} item={draft} fields={['title', 'description']} change={edit} />
        </div>
        <h3 className="font-bold text-lg">Lessons</h3>
        {draft.lessons.map((lesson, i) => {
          const change = patch => child('lessons', i, patch);
          return <div className={panel} key={lesson.id || i}>
            <ItemControls index={i} rows={draft.lessons} replace={lessons => edit({ lessons })} />
            <label className="block">Lesson title<input className={input} value={lesson.title} onChange={e => change({ title: e.target.value })} /></label>
            <label className="block">Lesson content<textarea className={input} rows={4} value={lesson.content || ''} onChange={e => change({ content: e.target.value })} /></label>
            <label className="block">Optional public document ID<input className={input} value={lesson.document_id || ''} onChange={e => change({ document_id: e.target.value || null })} /></label>
            <div className="flex gap-4">
              <label><input type="checkbox" checked={lesson.is_required} onChange={e => change({ is_required: e.target.checked })} /> Required for assessment</label>
              <label><input type="checkbox" checked={lesson.is_published} onChange={e => change({ is_published: e.target.checked })} /> Include when published</label>
            </div>
            <Localized lang={lang} item={lesson} fields={['title','content']} change={change} />
            {lesson.id && !dirty ? <label className="block">Private video (MP4 or MOV, 50 MB max) {lesson.video_filename}
              <input className={input} type="file" accept="video/mp4,video/quicktime" onChange={e => video(e, lesson)} />
            </label> : <p>Save the draft before uploading a video.</p>}
          </div>;
        })}
        <button className={secondary} onClick={() => edit({ lessons: [...draft.lessons,
          { title: '', content: '', is_required: false, is_published: false }] })}>Add lesson</button>
        <h3 className="font-bold text-lg">Assessment</h3>
        {draft.questions.map((q, i) => {
          const change = patch => child('questions', i, patch);
          return <div key={q.id || i} className={panel}>
            <ItemControls index={i} rows={draft.questions} replace={questions => edit({ questions })} />
            <label className="block">Question<input className={input} value={q.prompt} onChange={e => change({ prompt: e.target.value })} /></label>
            <label className="block">Options, one per line<textarea className={input} rows={4} value={q.options.join('\n')}
              onChange={e => change({ options: e.target.value.split('\n'), correct_indices: [] })} /></label>
            <fieldset><legend>Correct options · select every valid answer</legend>
              {q.options.map((option, index) => <label className="block mt-1" key={index}>
                <input type="checkbox" checked={q.correct_indices.includes(index)} onChange={e => change({
                  correct_indices: e.target.checked ? [...q.correct_indices, index] : q.correct_indices.filter(n => n !== index),
                })} /> {option}
              </label>)}
            </fieldset>
            <Localized lang={lang} item={q} fields={['prompt','options']} change={change} />
          </div>;
        })}
        <button className={secondary} onClick={() => edit({ questions: [...draft.questions,
          { prompt: '', options: [], correct_indices: [] }] })}>Add question</button>
        <div className={panel}>
          <label className="block">Passing percentage<input className={input} type="number" min="0" max="100" value={draft.passing_percent ?? ''}
            onChange={e => edit({ passing_percent: e.target.value === '' ? null : Number(e.target.value) })} /></label>
          <label className="block">Retry policy<select className={input} value={draft.allow_retry ?? ''}
            onChange={e => edit({ allow_retry: e.target.value === '' ? null : e.target.value === 'true' })}>
            <option value="">Choose policy</option><option value="true">Allow retries</option><option value="false">One attempt</option>
          </select></label>
          <label className="block"><input type="checkbox" checked={draft.certification_enabled}
            onChange={e => edit({ certification_enabled: e.target.checked })} /> Issue certificates</label>
          {draft.certification_enabled && <label className="block">Certificate title<input className={input} value={draft.certificate_title || ''}
            onChange={e => edit({ certificate_title: e.target.value })} /></label>}
        </div>
        <div className="flex gap-4 sticky bottom-0 border-t py-4 bg-white px-4">
          <button className={primary} disabled={!dirty || !draft.title.trim()} onClick={save}>Save draft</button>
          {draft.id && <>
            <button className={secondary} disabled={dirty} onClick={publish}>{draft.is_published ? 'Unpublish' : 'Publish'}</button>
            <button className="text-red-700 ml-auto" disabled={dirty} onClick={archive}>Archive</button>
          </>}
        </div>
      </fieldset>}
    </div>
  </div>;
}
