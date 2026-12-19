import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const fields = { APP_STRING: ['value'], DOCUMENT: ['title'], FAQ: ['question', 'answer'] };
const blank = { entity_type: 'APP_STRING', entity_id: '', field: 'value', value: '' };
const input = 'block w-full mt-1 px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm';
const button = 'rounded-lg px-4 py-2 bg-[#0055b8] text-white font-semibold disabled:opacity-50';

export default function TranslationsManager() {
  const { role } = useAuth();
  const canEdit = ['SUPER_ADMIN', 'CONTENT_ADMIN'].includes(role);
  const [languages, setLanguages] = useState([]);
  const [code, setCode] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setResult(null);
    const timer = setTimeout(async () => {
      try {
        if (!code) {
          const { data } = await api.get('/admin/languages');
          if (!active) return;
          setLanguages(data);
          setCode((data.find(item => item.is_default) || data[0])?.code || '');
        } else {
          const response = await api.get('/admin/translations', {
            language_code: code, q: search.trim(), page,
          });
          if (active) setResult(response);
        }
      } catch (err) {
        if (active) setError(err.message || 'Unable to load translations.');
      } finally {
        if (active) setLoading(false);
      }
    }, search ? 250 : 0);
    return () => { active = false; clearTimeout(timer); };
  }, [code, search, page, reload]);

  async function save(event) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { entity_type, entity_id, field, value } = draft;
      await api.put('/admin/translations', { language_code: code, entity_type, entity_id, field, value });
      setNotice('Saved ' + entity_id + ' (' + code + ').');
      setDraft(null);
      setReload(n => n + 1);
    } catch (err) {
      setError(err.message || 'Save failed. Your changes are still in the editor.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 text-sm text-slate-800">
      <div className="flex flex-wrap gap-4 items-end">
        <label>Language
          <select className={input} value={code} disabled={!!draft || !languages.length}
            onChange={e => { setCode(e.target.value); setPage(1); setNotice(''); }}>
            {languages.map(lang => <option key={lang.code} value={lang.code}>
              {lang.native_name || lang.name} ({lang.code}){lang.is_active ? '' : ' · inactive'}
            </option>)}
          </select>
        </label>
        <label className="flex-1 min-w-48">Find a key, entity or field
          <input type="search" maxLength={100} className={input} value={search} disabled={!!draft}
            onChange={e => { setSearch(e.target.value); setPage(1); setNotice(''); }} />
        </label>
        {canEdit && <button className={button} disabled={!code || !!draft || loading}
          onClick={() => { setNotice(''); setDraft(blank); }}>Add translation</button>}
      </div>
      {error && <div role="alert" className="text-red-700">{error}
        {!draft && <button className="ml-2 underline" onClick={() => setReload(n => n + 1)}>Retry</button>}
      </div>}
      {notice && <p role="status" className="text-green-800">{notice}</p>}
      {draft && <form onSubmit={save} className="bg-white rounded-xl p-5 border space-y-4">
        <fieldset disabled={saving} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <label>Type<select className={input} value={draft.entity_type} disabled={!!draft.id}
              onChange={e => setDraft({ ...draft, entity_type: e.target.value, field: fields[e.target.value][0] })}>
              {Object.keys(fields).map(type => <option key={type}>{type}</option>)}
            </select></label>
            <label>{draft.entity_type === 'APP_STRING' ? 'Translation key' : 'Entity ID'}
              <input className={input} required maxLength={150} readOnly={!!draft.id} value={draft.entity_id}
                onChange={e => setDraft({ ...draft, entity_id: e.target.value })} />
            </label>
            <label>Field<select className={input} value={draft.field} disabled={!!draft.id}
              onChange={e => setDraft({ ...draft, field: e.target.value })}>
              {fields[draft.entity_type].map(field => <option key={field}>{field}</option>)}
            </select></label>
          </div>
          <label className="block">Translation ({code})
            <textarea className={input} rows={4} required maxLength={10000} value={draft.value}
              onChange={e => setDraft({ ...draft, value: e.target.value })} />
          </label>
          <button className={button} disabled={!draft.value.trim()}>{saving ? 'Saving…' : 'Save translation'}</button>
          <button type="button" className="ml-4" onClick={() => { setDraft(null); setError(''); }}>Cancel</button>
        </fieldset>
      </form>}
      {loading && <p role="status">Loading translations…</p>}
      {!loading && !error && !languages.length && <p>No languages configured.</p>}
      {result && <section className="bg-white border rounded-xl divide-y divide-slate-200">
        {!result.data.length && <p className="p-5">No matching translations for this language.</p>}
        {result.data.map(row => (
          <div className="p-4 flex gap-4 items-start" key={row.id}>
            <div className="min-w-0 flex-1 break-words">
              <strong>{row.entity_id}</strong>
              <span className="ml-2 text-slate-500">{row.entity_type} · {row.field}</span>
              <p className="whitespace-pre-wrap mt-2">{row.value}</p>
            </div>
            {canEdit && <button disabled={!!draft} className="text-blue-700 font-semibold disabled:opacity-50"
              onClick={() => { setNotice(''); setDraft(row); }}>Edit</button>}
          </div>
        ))}
        {result.meta.totalPages > 1 && <div className="p-4 flex justify-between">
          <button disabled={!!draft || page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page} of {result.meta.totalPages}</span>
          <button disabled={!!draft || page >= result.meta.totalPages} onClick={() => setPage(page + 1)}>Next</button>
        </div>}
      </section>}
    </div>
  );
}
