/**
 * admin-dashboard/src/components/PriceSheetsTable.jsx
 *
 * 1. What this file does:
 *    Renders the distributor price sheets table inside PricingManager.jsx with
 *    publish/unpublish toggle, signed preview link, and delete actions.
 * 2. Overall design:
 *    Standalone presentational + action component isolating sheet management
 *    from PricingManager's existing update form.
 * 3. Elements in the file:
 *    - PriceSheetsTable component
 * 4. Final output of the file:
 *    Exported React component rendered beneath Pricing Updates table.
 */

import React from 'react';
import { api } from '../api/client';

export default function PriceSheetsTable({ sheets, canEdit, onChanged, onError, onNotice }) {
  const handleTogglePublish = async (sheet) => {
    try {
      await api.patch(`/admin/pricing/sheets/${sheet.id}`, { is_published: !sheet.is_published });
      onNotice?.(`Price sheet "${sheet.title}" ${sheet.is_published ? 'unpublished' : 'published'}.`);
      onChanged?.();
    } catch (err) {
      onError?.(err.message || 'Failed to update price sheet status.');
    }
  };

  const handlePreview = async (sheet) => {
    try {
      const res = await api.get(`/admin/pricing/sheets/${sheet.id}/preview`);
      const url = res.data?.download_url || res.data?.url;
      if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
      } else {
        onError?.('No preview file attached to this price sheet.');
      }
    } catch (err) {
      onError?.(err.message || 'Unable to generate preview URL.');
    }
  };

  const handleDelete = async (sheet) => {
    if (!window.confirm(`Delete price sheet "${sheet.title}"?`)) return;
    try {
      await api.delete(`/admin/pricing/sheets/${sheet.id}`);
      onNotice?.(`Price sheet "${sheet.title}" deleted.`);
      onChanged?.();
    } catch (err) {
      onError?.(err.message || 'Failed to delete price sheet.');
    }
  };

  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
      <div className="p-4 border-b border-slate-200 font-bold text-xs uppercase text-slate-600">
        Distributor Price Sheets ({sheets.length})
      </div>
      <table className="w-full text-left text-xs">
        <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
          <tr>
            <th className="p-3">Title</th>
            <th className="p-3">Region</th>
            <th className="p-3">Format</th>
            <th className="p-3">Effective</th>
            <th className="p-3">Status</th>
            <th className="p-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {sheets.map((s) => (
            <tr key={s.id}>
              <td className="p-3 font-semibold text-slate-900">{s.title}</td>
              <td className="p-3">{s.region} ({s.currency})</td>
              <td className="p-3 font-mono">{s.format}</td>
              <td className="p-3">{String(s.effective_date || '').slice(0, 10)}</td>
              <td className="p-3">{s.is_published ? 'Published' : 'Draft'}</td>
              <td className="p-3 text-right space-x-2">
                <button onClick={() => handlePreview(s)} className="text-[#0055b8] font-semibold">Preview</button>
                {canEdit && (
                  <>
                    <button onClick={() => handleTogglePublish(s)} className="text-slate-700 font-semibold">
                      {s.is_published ? 'Unpublish' : 'Publish'}
                    </button>
                    <button onClick={() => handleDelete(s)} className="text-rose-600 font-semibold">Delete</button>
                  </>
                )}
              </td>
            </tr>
          ))}
          {sheets.length === 0 && (
            <tr><td colSpan={6} className="p-6 text-center text-slate-400">No price sheets uploaded yet.</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
