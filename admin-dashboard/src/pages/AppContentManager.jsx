/**
 * admin-dashboard/src/pages/AppContentManager.jsx
 *
 * 1. What this file does:
 *    Admin CMS editor for public AppContent keys (about, contact, terms, privacy,
 *    warranty, settings) backed by GET/PUT /api/v1/admin/content/:key.
 * 2. Overall design:
 *    Key selector loads existing JSON/text value; validates JSON before saving via PUT.
 * 3. Elements in the file:
 *    - AppContentManager component
 * 4. Final output of the file:
 *    Default exported React component mounted at /admin/content.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const KNOWN_KEYS = ['about', 'contact', 'terms', 'privacy', 'warranty', 'settings'];

export default function AppContentManager() {
  const { canWrite } = useAuth();
  const [selectedKey, setSelectedKey] = useState('about');
  const [rawValue, setRawValue] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadKey = useCallback(async (key) => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await api.get(`/admin/content/${encodeURIComponent(key)}`);
      const data = res.data || {};
      const val = data.value ?? data.content ?? data;
      setRawValue(typeof val === 'string' ? val : JSON.stringify(val, null, 2));
      setIsActive(data.is_active !== false);
    } catch (err) {
      if (err.status === 404) {
        setRawValue('{}');
        setIsActive(true);
      } else {
        setError(err.message || 'Failed to load content key.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadKey(selectedKey);
  }, [selectedKey, loadKey]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    setError('');
    setNotice('');
    let parsed;
    try {
      parsed = JSON.parse(rawValue);
    } catch {
      parsed = rawValue;
    }
    try {
      await api.put(`/admin/content/${encodeURIComponent(selectedKey)}`, {
        value: parsed,
        is_active: Boolean(isActive),
      });
      setNotice(`Saved content for "${selectedKey}".`);
    } catch (err) {
      setError(err.message || 'Failed to save content.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-wrap gap-2">
        {KNOWN_KEYS.map((k) => (
          <button
            key={k}
            onClick={() => setSelectedKey(k)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase ${
              selectedKey === k ? 'bg-[#0055b8] text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {k}
          </button>
        ))}
      </div>

      {notice && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

      <form onSubmit={handleSave} className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-slate-900">Content Key: <span className="font-mono text-[#0055b8]">{selectedKey}</span></h3>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input type="checkbox" disabled={!canWrite} checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Published / Active
          </label>
        </div>

        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">Loading content...</div>
        ) : (
          <textarea
            rows={14}
            readOnly={!canWrite}
            value={rawValue}
            onChange={(e) => setRawValue(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
          />
        )}

        {canWrite && (
          <button type="submit" className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white">
            Save Content
          </button>
        )}
      </form>
    </div>
  );
}
