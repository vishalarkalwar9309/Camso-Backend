/**
 * admin-dashboard/src/pages/NotificationsManager.jsx
 *
 * 1. What this file does:
 *    Admin CMS manager for the product updates & notifications feed (/admin/notifications)
 *    plus direct FCM push dispatch (/admin/notifications/send).
 * 2. Overall design:
 *    Uses MARKETING / SUPER_ADMIN write gating (matching notifications.admin.routes.js).
 * 3. Elements in the file:
 *    - NotificationsManager component
 * 4. Final output of the file:
 *    Default exported React component mounted at /admin/notifications.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function NotificationsManager() {
  const { canWriteCampaigns: canWrite } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ notification_type: 'NEW_LAUNCH', title: '', body: '', product_id: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/notifications', { page: 1, pageSize: 30 });
      const raw = res.data;
      setItems(Array.isArray(raw) ? raw : (raw?.items || raw?.notifications || []));
    } catch (err) {
      setError(err.message || 'Failed to load notifications.');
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
      await api.post('/admin/notifications', {
        notification_type: form.notification_type,
        ...(form.product_id.trim() ? { product_id: form.product_id.trim() } : {}),
        translations: [
          { language_code: 'en', field: 'title', value: form.title.trim() },
          { language_code: 'en', field: 'body', value: form.body.trim() },
        ],
      });
      setNotice('Notification draft created.');
      setForm({ notification_type: 'NEW_LAUNCH', title: '', body: '', product_id: '' });
      load();
    } catch (err) {
      setError(err.message || 'Failed to create notification.');
    }
  };

  const handlePublish = async (item) => {
    if (!canWrite) return;
    setError('');
    setNotice('');
    try {
      await api.patch(`/admin/notifications/${item.id}`, { status: 'SENT' });
      setNotice('Notification marked SENT.');
      load();
    } catch (err) {
      setError(err.message || 'Failed to update notification.');
    }
  };

  const handleBroadcast = async (item) => {
    if (!canWrite) return;
    setError('');
    setNotice('');
    try {
      const res = await api.post('/admin/notifications/send', {
        title: item.title || item.notification_type,
        body: item.body || '',
        target_type: 'ALL_USERS',
      });
      setNotice(`Dispatch processed (success: ${res.data?.successCount ?? 0}, mock: ${Boolean(res.data?.is_mock)}).`);
    } catch (err) {
      setError(err.message || 'Push dispatch failed.');
    }
  };

  return (
    <div className="space-y-6">
      {notice && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

      {canWrite && (
        <form onSubmit={handleCreate} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Create Product Update / Notification</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select value={form.notification_type} onChange={(e) => setForm({ ...form, notification_type: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
              <option value="NEW_LAUNCH">New Launch</option>
              <option value="DISCONTINUED">Discontinued</option>
              <option value="PROMOTION">Promotion</option>
            </select>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Title *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })} placeholder="Product ID (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          </div>
          <textarea required rows={2} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Message body *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <button type="submit" className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white">Create Notification</button>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">Loading notifications...</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3">Type</th>
                <th className="p-3">Title</th>
                <th className="p-3">Status</th>
                {canWrite && <th className="p-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => (
                <tr key={item.id}>
                  <td className="p-3 font-mono font-bold">{item.notification_type}</td>
                  <td className="p-3">
                    <div className="font-semibold text-slate-900">{item.title || '—'}</div>
                    <div className="text-slate-500">{item.body || ''}</div>
                  </td>
                  <td className="p-3">{item.status}</td>
                  {canWrite && (
                    <td className="p-3 text-right space-x-2">
                      {item.status !== 'SENT' && (
                        <button onClick={() => handlePublish(item)} className="text-emerald-700 font-semibold">Mark Sent</button>
                      )}
                      <button onClick={() => handleBroadcast(item)} className="text-[#0055b8] font-semibold">Send Push</button>
                    </td>
                  )}
                </tr>
              ))}
              {items.length === 0 && (
                <tr><td colSpan={canWrite ? 4 : 3} className="p-6 text-center text-slate-400">No notifications found.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
