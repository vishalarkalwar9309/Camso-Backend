/**
 * admin-dashboard/src/pages/CategoriesManager.jsx
 *
 * 1. What this file does:
 *    Admin CMS manager for creating, editing, and toggling product categories
 *    backed by /api/v1/admin/categories.
 * 2. Overall design:
 *    Controlled form + table reusing api.js and AuthContext role gating.
 * 3. Elements in the file:
 *    - CategoriesManager component
 * 4. Final output of the file:
 *    Default exported React component mounted at /admin/categories.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

export default function CategoriesManager() {
  const { canWrite } = useAuth();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ name: '', slug: '', description: '', sort_order: 0, is_active: true });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/categories');
      const list = Array.isArray(res.data) ? res.data : (res.data?.items || []);
      setCategories(list);
    } catch (err) {
      setError(err.message || 'Failed to load categories.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!canWrite) return;
    setError('');
    setNotice('');
    try {
      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || undefined,
        description: form.description.trim() || undefined,
        sort_order: Number(form.sort_order) || 0,
        is_active: Boolean(form.is_active),
      };
      if (editingId) {
        await api.patch(`/admin/categories/${editingId}`, payload);
        setNotice('Category updated.');
      } else {
        await api.post('/admin/categories', payload);
        setNotice('Category created.');
      }
      setEditingId(null);
      setForm({ name: '', slug: '', description: '', sort_order: 0, is_active: true });
      load();
    } catch (err) {
      setError(err.message || 'Failed to save category.');
    }
  };

  const handleToggleActive = async (cat) => {
    if (!canWrite) return;
    try {
      await api.patch(`/admin/categories/${cat.id}`, { is_active: !cat.is_active });
      load();
    } catch (err) {
      setError(err.message || 'Failed to update status.');
    }
  };

  return (
    <div className="space-y-6">
      {notice && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

      {canWrite && (
        <form onSubmit={handleSubmit} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
          <h3 className="text-sm font-bold text-slate-900">{editingId ? 'Edit Category' : 'Add Product Category'}</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Category Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="Slug (auto if blank)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <input type="number" value={form.sort_order} onChange={(e) => setForm({ ...form, sort_order: e.target.value })} placeholder="Sort order" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
              Active
            </label>
          </div>
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Description" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
          <div className="flex gap-2">
            <button type="submit" className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white">
              {editingId ? 'Save Changes' : 'Create Category'}
            </button>
            {editingId && (
              <button type="button" onClick={() => { setEditingId(null); setForm({ name: '', slug: '', description: '', sort_order: 0, is_active: true }); }} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-600">
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">Loading categories...</div>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="p-3">Name</th>
                <th className="p-3">Slug</th>
                <th className="p-3">Order</th>
                <th className="p-3">Status</th>
                {canWrite && <th className="p-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((cat) => (
                <tr key={cat.id}>
                  <td className="p-3 font-semibold text-slate-900">{cat.name}</td>
                  <td className="p-3 font-mono text-slate-500">{cat.slug}</td>
                  <td className="p-3">{cat.sort_order ?? 0}</td>
                  <td className="p-3">{cat.is_active ? 'Active' : 'Inactive'}</td>
                  {canWrite && (
                    <td className="p-3 text-right space-x-2">
                      <button onClick={() => { setEditingId(cat.id); setForm({ name: cat.name || '', slug: cat.slug || '', description: cat.description || '', sort_order: cat.sort_order ?? 0, is_active: Boolean(cat.is_active) }); }} className="text-[#0055b8] font-semibold">Edit</button>
                      <button onClick={() => handleToggleActive(cat)} className="text-slate-600 font-semibold">{cat.is_active ? 'Disable' : 'Enable'}</button>
                    </td>
                  )}
                </tr>
              ))}
              {categories.length === 0 && (
                <tr><td colSpan={canWrite ? 5 : 4} className="p-6 text-center text-slate-400">No categories found.</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
