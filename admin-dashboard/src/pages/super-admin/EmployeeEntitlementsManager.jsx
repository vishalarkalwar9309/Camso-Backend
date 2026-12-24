/**
 * admin-dashboard/src/pages/super-admin/EmployeeEntitlementsManager.jsx
 *
 * 1. What this file does:
 *    Super Admin tool to grant or revoke internal CEAT employee portal entitlement
 *    for a registered User ID via PUT /api/v1/admin/employee-entitlements/:userId.
 * 2. Overall design:
 *    Explicit ID + boolean action form enforcing SUPER_ADMIN governance.
 * 3. Elements in the file:
 *    - EmployeeEntitlementsManager component
 * 4. Final output of the file:
 *    Default exported React component mounted at /super-admin/employees.
 */

import React, { useState } from 'react';
import { api } from '../../api/client';

export default function EmployeeEntitlementsManager() {
  const [userId, setUserId] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = userId.trim();
    if (!trimmed) return;
    setSubmitting(true);
    setError('');
    setResult(null);
    try {
      const res = await api.put(`/admin/employee-entitlements/${encodeURIComponent(trimmed)}`, {
        enabled: Boolean(enabled),
      });
      setResult(res.data || { user_id: trimmed, enabled });
    } catch (err) {
      setError(err.message || 'Failed to update employee entitlement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-2">
        <h2 className="text-lg font-bold text-slate-900">Internal Employee Entitlements</h2>
        <p className="text-xs text-slate-500">
          Grant or revoke employee portal access for an independently verified registered User ID.
          BusinessUser IDs are not accepted. Changes are recorded in the immutable audit ledger.
        </p>
      </div>

      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}
      {result && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          Updated <span className="font-mono font-bold">{result.user_id}</span> → employee access{' '}
          <strong>{result.enabled ? 'ENABLED' : 'REVOKED'}</strong>.
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1">Registered User ID *</label>
          <input
            required
            value={userId}
            onChange={(e) => setUserId(e.target.value)}
            placeholder="e.g. cmv..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
          />
        </div>
        <div className="flex items-center gap-4 text-xs">
          <label className="flex items-center gap-2">
            <input type="radio" checked={enabled} onChange={() => setEnabled(true)} />
            Approve / Enable
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={!enabled} onChange={() => setEnabled(false)} />
            Revoke / Disable
          </label>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
        >
          {submitting ? 'Updating...' : 'Apply Entitlement Change'}
        </button>
      </form>
    </div>
  );
}
