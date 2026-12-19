import React, { useEffect, useState } from 'react';
import { api } from '../api/client';

const types = {
  LOGO: 'Logo', MARKETING_ASSET: 'Marketing asset', CAMPAIGN_MATERIAL: 'Campaign material',
  LAUNCH_KIT: 'Launch kit', SALES_PRESENTATION: 'Sales presentation',
};
const roles = { DEALER: 'Dealer', DISTRIBUTOR: 'Distributor', OEM_PARTNER: 'OEM partner', EMPLOYEE: 'Employee' };
const empty = { title: '', description: '', asset_type: 'LOGO', is_public: false, allowed_roles: [] };
const input = 'mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2';
const primary = 'rounded-lg bg-[#0055b8] px-4 py-2 font-semibold text-white disabled:opacity-50';
const secondary = 'rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:opacity-50';
const base = '/admin/assets';

export default function AssetsManager() {
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [list, setList] = useState(null);
  const [draft, setDraft] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setList(null);
    setError('');
    api.get(base, { page, pageSize: 12, ...(category ? { category } : {}) })
      .then(result => {
        if (!active) return;
        if (page > 1 && !result.data.length) setPage(page - 1);
        else setList(result);
      })
      .catch(err => { if (active) setError(err.message || 'Unable to load assets.'); });
    return () => { active = false; };
  }, [category, page, revision]);

  function select(row) {
    setDraft(row);
    setDirty(false);
    setPreview('');
    setNotice('');
    setError('');
  }

  function edit(changes) {
    setDraft({ ...draft, ...changes });
    setDirty(true);
    setNotice('');
    setPreview('');
  }

  async function run(operation, message, archive = false) {
    setBusy(true);
    setNotice('');
    setError('');
    setPreview('');
    try {
      const result = await operation();
      if (message) {
        select(archive ? null : result.data);
        setNotice(message);
        setRevision(n => n + 1);
      } else {
        setPreview(result.data.download_url);
      }
    } catch (err) {
      setError(err.message || 'Unable to complete this action.');
    } finally {
      setBusy(false);
    }
  }

  const path = base + '/' + draft?.id;
  function save(event) {
    event.preventDefault();
    const { title, description, asset_type, is_public, allowed_roles } = draft;
    const data = { title, description, asset_type, is_public, allowed_roles };
    run(() => draft.id ? api.patch(path, data) : api.post(base, data), 'Draft saved.');
  }

  function upload(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    if (file.size > 50 * 1024 * 1024) return setError('Choose a file no larger than 50 MB.');
    const form = new FormData();
    form.append('file', file);
    run(() => api.upload(path + '/upload', form), 'File saved. Preview the draft before publishing.');
  }

  const canPublish = draft?.file_name && (draft.is_public || draft.allowed_roles.length > 0);
  return (
    <div className="space-y-4 text-sm text-slate-800">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label>Filter by category
          <select className={input} value={category} onChange={e => { setCategory(e.target.value); setPage(1); }}>
            <option value="">All categories</option>
            {Object.entries(types).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
          </select>
        </label>
        <button className={primary} disabled={busy || dirty}
          onClick={() => select({ ...empty, asset_type: category || 'LOGO' })}>New asset</button>
      </div>
      {error && <p role="alert" className="text-red-700">{error}
        {!list && <button className="ml-3 underline" onClick={() => setRevision(n => n + 1)}>Retry</button>}
      </p>}
      {(notice || busy) && <p role="status" className="text-blue-800">{busy ? 'Working…' : notice}</p>}
      <div className="grid gap-5 lg:grid-cols-2 items-start">
        <section className="rounded-xl border bg-white divide-y divide-slate-200">
          {!list && !error && <p className="p-5">Loading assets…</p>}
          {list && !list.data.length && <p className="p-5">No assets in this category.</p>}
          {list?.data.map(row => (
            <button key={row.id} disabled={busy || dirty} aria-pressed={draft?.id === row.id}
              onClick={() => select(row)}
              className="w-full flex items-start gap-4 p-4 text-left hover:bg-slate-50 aria-pressed:bg-blue-50">
              <span className="flex-1 min-w-0 break-words">
                <strong>{row.title}</strong>
                <span className="block text-xs text-slate-600 mt-1">{types[row.asset_type]} · {row.is_public ? 'Public' : 'Restricted'}</span>
              </span>
              <span className={row.is_published ? 'text-green-800' : 'text-slate-500'}>{row.is_published ? 'Published' : 'Draft'}</span>
            </button>
          ))}
          {list?.meta.totalPages > 1 && <div className="flex justify-between p-4">
            <button disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span>{page} / {list.meta.totalPages}</span>
            <button disabled={page >= list.meta.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>}
        </section>
        {draft && <section className="rounded-xl border bg-white p-5 space-y-5">
          <div className="flex justify-between">
            <h3 className="text-base font-bold">{draft.id ? 'Edit asset' : 'New draft'}</h3>
            <button disabled={busy} onClick={() => select(null)}>{dirty ? 'Discard changes' : 'Close'}</button>
          </div>
          {draft.is_published && <p className="text-amber-800">Saving changes or replacing this file will unpublish the asset.</p>}
          <form onSubmit={save}>
            <fieldset disabled={busy} className="space-y-3">
              <label className="block">Title<input className={input} required maxLength={160} value={draft.title}
                onChange={e => edit({ title: e.target.value })} /></label>
              <label className="block">Description<textarea className={input} maxLength={2000}
                value={draft.description || ''} onChange={e => edit({ description: e.target.value })} /></label>
              <label className="block">Asset category<select className={input} value={draft.asset_type}
                onChange={e => edit({ asset_type: e.target.value, is_public: false })}>
                {Object.entries(types).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
              </select></label>
              {draft.asset_type === 'LOGO' && <label className="block">
                <input type="checkbox" checked={draft.is_public}
                  onChange={e => edit({ is_public: e.target.checked, allowed_roles: [] })} /> Public logo
              </label>}
              {!draft.is_public && <fieldset className="grid grid-cols-2 gap-2">
                <legend className="font-semibold mb-2">Allowed roles</legend>
                {Object.entries(roles).map(([id, label]) => (
                  <label key={id}><input type="checkbox" checked={draft.allowed_roles.includes(id)}
                    onChange={e => edit({ allowed_roles: e.target.checked
                      ? [...draft.allowed_roles, id] : draft.allowed_roles.filter(role => role !== id) })} /> {label}</label>
                ))}
              </fieldset>}
              <button className={primary} disabled={!dirty || !draft.title.trim()}>Save draft</button>
            </fieldset>
          </form>
          {draft.id && <fieldset disabled={dirty || busy} className="border-t pt-4 space-y-3">
            <label className="block">{draft.file_name ? 'Replace file' : 'Upload file'}
              <input type="file" className={input} accept="application/pdf,image/jpeg,image/png,image/webp" onChange={upload} />
            </label>
            <p className="text-xs text-slate-600">PDF, JPEG, PNG or WebP · 50 MB maximum</p>
            {draft.file_name && <div className="space-y-2">
              <p className="break-all">{draft.file_name}</p>
              <button className={secondary} onClick={() => run(() => api.get(path + '/preview'))}>Preview</button>
              {preview && (draft.mime_type === 'application/pdf'
                ? <iframe title="PDF preview" referrerPolicy="no-referrer" className="w-full h-80" src={preview} />
                : <img className="max-h-72 max-w-full" referrerPolicy="no-referrer" alt="Asset preview" src={preview} />)}
            </div>}
            <div className="flex gap-3 justify-between">
              <button className={primary} disabled={!draft.is_published && !canPublish}
                onClick={() => run(() => api.patch(path, { is_published: !draft.is_published }),
                  draft.is_published ? 'Asset unpublished.' : 'Asset published.')}>
                {draft.is_published ? 'Unpublish' : 'Publish'}
              </button>
              <button className="text-red-700" onClick={() => {
                if (window.confirm('Archive this asset and remove it from the library?')) {
                  run(() => api.delete(path), 'Asset archived.', true);
                }
              }}>Archive</button>
            </div>
          </fieldset>}
        </section>}
      </div>
    </div>
  );
}
