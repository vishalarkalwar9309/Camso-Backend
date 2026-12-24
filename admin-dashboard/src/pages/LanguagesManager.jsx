/**
 * admin-dashboard/src/pages/LanguagesManager.jsx
 *
 * 1. What this file does:
 *    Admin CMS manager for registering and toggling supported EU/global languages
 *    backed by /api/v1/admin/languages.
 * 2. Overall design:
 *    Create form + table with active/default status management.
 * 3. Elements in the file:
 *    - LanguagesManager component
 * 4. Final output of the file:
 *    Default exported React component mounted at /admin/languages.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function LanguagesManager() {
  const { canWrite } = useAuth();
  const [languages, setLanguages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ code: '', name: '', native_name: '', is_active: true, is_default: false });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/languages');
      const list = Array.isArray(res.data) ? res.data : (res.data?.items || []);
      setLanguages(list);
    } catch (err) {
      setError(err.message || 'Failed to load languages.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    setError('');
    setNotice('');
    try {
      await api.post('/admin/languages', {
        code: form.code.trim().toLowerCase(),
        name: form.name.trim(),
        native_name: form.native_name.trim() || form.name.trim(),
        is_active: Boolean(form.is_active),
        is_default: Boolean(form.is_default),
      });
      setNotice('Language added.');
      setForm({ code: '', name: '', native_name: '', is_active: true, is_default: false });
      load();
    } catch (err) {
      setError(err.message || 'Failed to add language.');
    }
  };

  const handleToggle = async (lang) => {
    if (!canWrite) return;
    try {
      await api.patch(`/admin/languages/${lang.code}`, { is_active: !lang.is_active });
      load();
    } catch (err) {
      setError(err.message || 'Failed to update language.');
    }
  };

  return (
    <div className="space-y-6">
      {notice && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

      {canWrite && (
        <form onSubmit={handleCreate} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Register Language</h3>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            <input required maxLength={5} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="ISO code (e.g. es)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="English Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input value={form.native_name} onChange={(e) => setForm({ ...form, native_name: e.target.value })} placeholder="Native Name" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Active
            </label>
            <button type="submit" className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white">Add Language</button>
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">Loading languages...</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3">Code</th>
                <th className="p-3">Name</th>
                <th className="p-3">Native</th>
                <th className="p-3">Default</th>
                <th className="p-3">Status</th>
                {canWrite && <th className="p-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {languages.map((lang) => (
                <tr key={lang.code}>
                  <td className="p-3 font-mono font-bold uppercase">{lang.code}</td>
                  <td className="p-3">{lang.name}</td>
                  <td className="p-3">{lang.native_name || lang.native || '—'}</td>
                  <td className="p-3">{lang.is_default ? 'Yes' : 'No'}</td>
                  <td className="p-3">{lang.is_active ? 'Active' : 'Inactive'}</td>
                  {canWrite && (
                    <td className="p-3 text-right">
                      <button onClick={() => handleToggle(lang)} className="text-[#0055b8] font-semibold">
                        {lang.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {languages.length === 0 && (
                <tr><td colSpan={canWrite ? 6 : 5} className="p-6 text-center text-slate-400">No languages registered.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
