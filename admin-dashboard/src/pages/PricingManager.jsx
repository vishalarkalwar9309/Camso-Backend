import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import PriceSheetsTable from '../components/PriceSheetsTable';

export default function PricingManager() {
  const { role } = useAuth();
  const canEdit = ['SUPER_ADMIN', 'CONTENT_ADMIN', 'MARKETING'].includes(role);

  const [updates, setUpdates] = useState([]);
  const [sheets, setSheets] = useState([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [updateForm, setUpdateForm] = useState({
    title: '',
    product_name: '',
    product_code: '',
    region: 'GLOBAL',
    currency: 'EUR',
    unit_price: '',
    previous_price: '',
    effective_date: new Date().toISOString().slice(0, 10),
    change_summary: '',
    is_published: true,
    notify: false,
  });

  const [sheetForm, setSheetForm] = useState({
    title: '',
    region: 'GLOBAL',
    currency: 'EUR',
    effective_date: new Date().toISOString().slice(0, 10),
    format: 'PDF',
  });
  const [sheetFile, setSheetFile] = useState(null);

  const loadData = async () => {
    setError('');
    try {
      const [uRes, sRes] = await Promise.all([
        api.get('/admin/pricing/updates', { page: 1, pageSize: 50 }),
        api.get('/admin/pricing/sheets', { page: 1, pageSize: 50 }),
      ]);
      setUpdates(Array.isArray(uRes.data) ? uRes.data : []);
      setSheets(Array.isArray(sRes.data) ? sRes.data : []);
    } catch (err) {
      setError(err.message || 'Failed to load pricing data.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateUpdate = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setError('');
    setNotice('');
    try {
      await api.post('/admin/pricing/updates', {
        ...updateForm,
        unit_price: updateForm.unit_price ? Number(updateForm.unit_price) : null,
        previous_price: updateForm.previous_price ? Number(updateForm.previous_price) : null,
      });
      setNotice('Pricing update saved.');
      setUpdateForm({ ...updateForm, title: '', product_name: '', product_code: '', unit_price: '', previous_price: '', change_summary: '' });
      loadData();
    } catch (err) {
      setError(err.message || 'Failed to create pricing update.');
    }
  };

  const handleCreateSheet = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setError('');
    setNotice('');
    try {
      const created = await api.post('/admin/pricing/sheets', sheetForm);
      const id = created.data.id;
      if (sheetFile) {
        const fd = new FormData();
        fd.append('file', sheetFile);
        await api.upload(`/admin/pricing/sheets/${id}/upload`, fd);
        await api.patch(`/admin/pricing/sheets/${id}`, { is_published: true });
      }
      setNotice('Price sheet created.');
      setSheetForm({ ...sheetForm, title: '' });
      setSheetFile(null);
      loadData();
    } catch (err) {
      setError(err.message || 'Failed to create price sheet.');
    }
  };

  return (
    <div className="space-y-6">
      {notice && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

      {canEdit && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleCreateUpdate} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Publish Pricing Update</h3>
            <input required value={updateForm.title} onChange={(e) => setUpdateForm({ ...updateForm, title: e.target.value })} placeholder="Update Title *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input required value={updateForm.product_name} onChange={(e) => setUpdateForm({ ...updateForm, product_name: e.target.value })} placeholder="Product Name *" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input value={updateForm.product_code} onChange={(e) => setUpdateForm({ ...updateForm, product_code: e.target.value })} placeholder="Product Code / PID" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input value={updateForm.region} onChange={(e) => setUpdateForm({ ...updateForm, region: e.target.value })} placeholder="Region (GLOBAL/EU/FR)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input value={updateForm.currency} onChange={(e) => setUpdateForm({ ...updateForm, currency: e.target.value })} placeholder="Currency (EUR/USD)" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input type="number" step="0.01" value={updateForm.unit_price} onChange={(e) => setUpdateForm({ ...updateForm, unit_price: e.target.value })} placeholder="Unit Price" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input type="date" required value={updateForm.effective_date} onChange={(e) => setUpdateForm({ ...updateForm, effective_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            </div>
            <input value={updateForm.change_summary} onChange={(e) => setUpdateForm({ ...updateForm, change_summary: e.target.value })} placeholder="Change summary" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input type="checkbox" checked={updateForm.notify} onChange={(e) => setUpdateForm({ ...updateForm, notify: e.target.checked })} />
              Send FCM push notification to active distributors
            </label>
            <button type="submit" className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white">
              Save Pricing Update
            </button>
          </form>

          <form onSubmit={handleCreateSheet} className="bg-white p-5 rounded-xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Upload Price Sheet</h3>
            <input required value={sheetForm.title} onChange={(e) => setSheetForm({ ...sheetForm, title: e.target.value })} placeholder="Price Sheet Title *" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
            <div className="grid grid-cols-2 gap-2">
              <input value={sheetForm.region} onChange={(e) => setSheetForm({ ...sheetForm, region: e.target.value })} placeholder="Region" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input value={sheetForm.currency} onChange={(e) => setSheetForm({ ...sheetForm, currency: e.target.value })} placeholder="Currency" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input type="date" required value={sheetForm.effective_date} onChange={(e) => setSheetForm({ ...sheetForm, effective_date: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <select value={sheetForm.format} onChange={(e) => setSheetForm({ ...sheetForm, format: e.target.value })} className="rounded-lg border border-slate-300 px-3 py-2 text-xs">
                <option value="PDF">PDF</option>
                <option value="XLSX">XLSX</option>
                <option value="CSV">CSV</option>
              </select>
            </div>
            <input type="file" accept=".pdf,.xlsx,.csv" onChange={(e) => setSheetFile(e.target.files[0] || null)} className="text-xs" />
            <button type="submit" className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white">
              Create & Publish Price Sheet
            </button>
          </form>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
        <div className="p-4 border-b border-slate-200 font-bold text-xs uppercase text-slate-600">
          Pricing Updates ({updates.length}) · Price Sheets ({sheets.length})
        </div>
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
            <tr>
              <th className="p-3">Title</th>
              <th className="p-3">Product</th>
              <th className="p-3">Region</th>
              <th className="p-3">Price</th>
              <th className="p-3">Effective</th>
              <th className="p-3">Published</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {updates.map((u) => (
              <tr key={u.id}>
                <td className="p-3 font-semibold">{u.title}</td>
                <td className="p-3">{u.product_name} {u.product_code ? `(${u.product_code})` : ''}</td>
                <td className="p-3">{u.region}</td>
                <td className="p-3 font-bold">{u.formatted_price || '—'}</td>
                <td className="p-3">{String(u.effective_date || '').slice(0, 10)}</td>
                <td className="p-3">{u.is_published ? 'Published' : 'Draft'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PriceSheetsTable
        sheets={sheets}
        canEdit={canEdit}
        onChanged={loadData}
        onError={setError}
        onNotice={setNotice}
      />
    </div>
  );
}
