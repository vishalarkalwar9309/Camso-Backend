import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const STOCK_STATUSES = ['IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK', 'MADE_TO_ORDER'];

export default function AvailabilityManager() {
  const { role } = useAuth();
  const canEdit = ['SUPER_ADMIN', 'CONTENT_ADMIN'].includes(role);

  const [tab, setTab] = useState('inventory');
  const [records, setRecords] = useState([]);
  const [reports, setReports] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    product_id: '',
    region: 'GLOBAL',
    stock_status: 'IN_STOCK',
    available_qty: 0,
    lead_time_days: 0,
    lead_time_label: '',
    notes: '',
  });

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [availRes, reportsRes, prodRes] = await Promise.all([
        api.get('/admin/availability', { page: 1, pageSize: 50 }),
        api.get('/admin/availability/reports', { page: 1, pageSize: 50 }),
        api.get('/admin/products', { page: 1, pageSize: 100 }),
      ]);
      setRecords(Array.isArray(availRes.data) ? availRes.data : []);
      setReports(Array.isArray(reportsRes.data) ? reportsRes.data : []);
      setProducts(Array.isArray(prodRes.data) ? prodRes.data : []);
    } catch (err) {
      setError(err.message || 'Unable to load availability records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setError('');
    setNotice('');
    try {
      await api.post('/admin/availability', {
        ...form,
        available_qty: Number(form.available_qty) || 0,
        lead_time_days: Number(form.lead_time_days) || 0,
      });
      setNotice('Availability record created.');
      setForm({ product_id: '', region: 'GLOBAL', stock_status: 'IN_STOCK', available_qty: 0, lead_time_days: 0, lead_time_label: '', notes: '' });
      loadData();
    } catch (err) {
      setError(err.message || 'Failed to save availability record.');
    }
  };

  const handleDeactivate = async (id) => {
    if (!canEdit) return;
    try {
      await api.delete(`/admin/availability/${id}`);
      setNotice('Availability record deactivated.');
      loadData();
    } catch (err) {
      setError(err.message || 'Failed to deactivate record.');
    }
  };

  const handleReviewReport = async (id, reviewStatus, applyToInventory) => {
    if (!canEdit) return;
    try {
      await api.patch(`/admin/availability/reports/${id}`, {
        review_status: reviewStatus,
        apply_to_inventory: applyToInventory,
      });
      setNotice(`Dealer stock report marked ${reviewStatus}.`);
      loadData();
    } catch (err) {
      setError(err.message || 'Failed to review dealer report.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex gap-2">
        <button
          onClick={() => setTab('inventory')}
          className={`px-4 py-2 rounded-lg text-xs font-bold ${tab === 'inventory' ? 'bg-[#0055b8] text-white' : 'bg-white border border-slate-300 text-slate-700'}`}
        >
          Product Inventory ({records.length})
        </button>
        <button
          onClick={() => setTab('reports')}
          className={`px-4 py-2 rounded-lg text-xs font-bold ${tab === 'reports' ? 'bg-[#0055b8] text-white' : 'bg-white border border-slate-300 text-slate-700'}`}
        >
          Dealer Reverse-Flow Reports ({reports.length})
        </button>
      </div>

      {notice && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

      {tab === 'inventory' && (
        <div className="space-y-6">
          {canEdit && (
            <form onSubmit={handleCreate} className="bg-white p-5 rounded-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <select
                required
                value={form.product_id}
                onChange={(e) => setForm({ ...form, product_id: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">Select Product *</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>{p.pid} — {p.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
                placeholder="Region (e.g. GLOBAL, EU, FR)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <select
                value={form.stock_status}
                onChange={(e) => setForm({ ...form, stock_status: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                {STOCK_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <input
                type="number"
                min="0"
                value={form.available_qty}
                onChange={(e) => setForm({ ...form, available_qty: e.target.value })}
                placeholder="Available Qty"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="number"
                min="0"
                value={form.lead_time_days}
                onChange={(e) => setForm({ ...form, lead_time_days: e.target.value })}
                placeholder="Lead Time (days)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={form.lead_time_label}
                onChange={(e) => setForm({ ...form, lead_time_label: e.target.value })}
                placeholder="Lead Time Label (e.g. 2-4 days)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
              <button type="submit" className="sm:col-span-3 rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white w-fit">
                Add Availability Record
              </button>
            </form>
          )}

          <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                <tr>
                  <th className="p-3">Product</th>
                  <th className="p-3">Region / Hub</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Qty</th>
                  <th className="p-3">Lead Time</th>
                  <th className="p-3">Active</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr><td colSpan={7} className="p-4 text-slate-400">Loading...</td></tr>
                ) : records.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3 font-semibold">{r.product?.pid} — {r.product?.name}</td>
                    <td className="p-3">{r.region} {r.organization ? `(${r.organization.name})` : '(Central)'}</td>
                    <td className="p-3 font-bold">{r.stock_status}</td>
                    <td className="p-3">{r.available_qty}</td>
                    <td className="p-3">{r.lead_time_label || `${r.lead_time_days} days`}</td>
                    <td className="p-3">{r.is_active ? 'Yes' : 'Inactive'}</td>
                    <td className="p-3">
                      {canEdit && r.is_active && (
                        <button onClick={() => handleDeactivate(r.id)} className="text-rose-600 font-bold hover:underline">
                          Deactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
              <tr>
                <th className="p-3">Ref</th>
                <th className="p-3">Dealer / Org</th>
                <th className="p-3">Product</th>
                <th className="p-3">Reported Status</th>
                <th className="p-3">Qty</th>
                <th className="p-3">Review</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.map((rep) => (
                <tr key={rep.id}>
                  <td className="p-3 font-mono font-bold">{rep.reference}</td>
                  <td className="p-3">{rep.organization?.name || '—'}</td>
                  <td className="p-3">{rep.product_name}</td>
                  <td className="p-3 font-bold">{rep.stock_status}</td>
                  <td className="p-3">{rep.stock_quantity}</td>
                  <td className="p-3">{rep.review_status}</td>
                  <td className="p-3 space-x-2">
                    {canEdit && (
                      <>
                        <button onClick={() => handleReviewReport(rep.id, 'VERIFIED', false)} className="text-[#0055b8] font-bold hover:underline">
                          Verify
                        </button>
                        <button onClick={() => handleReviewReport(rep.id, 'APPLIED', true)} className="text-emerald-700 font-bold hover:underline">
                          Apply to Inventory
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
