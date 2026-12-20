import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const STATUS_OPTIONS = ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED', 'APPROVED', 'REJECTED', 'RESOLVED'];

const STATUS_BADGE = {
  SUBMITTED: 'bg-blue-50 text-blue-700 border-blue-200',
  UNDER_REVIEW: 'bg-amber-50 text-amber-700 border-amber-200',
  INFO_REQUESTED: 'bg-orange-50 text-orange-700 border-orange-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  RESOLVED: 'bg-slate-100 text-slate-700 border-slate-300',
};

export default function ClaimsManager() {
  const { role } = useAuth();
  const canEdit = ['SUPER_ADMIN', 'CONTENT_ADMIN'].includes(role);

  const [claims, setClaims] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [nextStatus, setNextStatus] = useState('UNDER_REVIEW');
  const [explanation, setExplanation] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [replyText, setReplyText] = useState('');

  const loadClaims = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/admin/claims', {
        page: 1,
        pageSize: 30,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(search.trim() ? { q: search.trim() } : {}),
      });
      setClaims(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(err.message || 'Unable to load claims.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClaims();
  }, [statusFilter]);

  const selectClaim = async (claimId) => {
    setError('');
    setNotice('');
    try {
      const res = await api.get(`/admin/claims/${claimId}`);
      const c = res.data;
      setSelected(c);
      setNextStatus(c.status || 'UNDER_REVIEW');
      setExplanation(c.status_explanation || '');
      setResolutionNotes(c.resolution_notes || '');
    } catch (err) {
      setError(err.message || 'Unable to load claim details.');
    }
  };

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    if (!selected || !canEdit) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.patch(`/admin/claims/${selected.id}/status`, {
        status: nextStatus,
        status_explanation: explanation,
        resolution_notes: resolutionNotes,
      });
      setSelected(res.data);
      setNotice(`Claim ${selected.claim_reference} updated to ${nextStatus}.`);
      loadClaims();
    } catch (err) {
      setError(err.message || 'Failed to update claim status.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!selected || !canEdit || !replyText.trim()) return;
    setBusy(true);
    setError('');
    try {
      await api.post(`/admin/claims/${selected.id}/messages`, { body: replyText.trim() });
      setReplyText('');
      setNotice('Reply sent to partner.');
      await selectClaim(selected.id);
    } catch (err) {
      setError(err.message || 'Failed to send reply.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenAttachment = async (att) => {
    if (!selected) return;
    try {
      const res = await api.get(`/admin/claims/${selected.id}/attachments/${att.id}/download`);
      if (res.data?.download_url) {
        window.open(res.data.download_url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setError(err.message || 'Unable to open attachment.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
          >
            <option value="">All Statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search claim #, product, serial, invoice..."
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs w-64"
          />
          <button
            onClick={loadClaims}
            className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white"
          >
            Search
          </button>
        </div>
        <span className="text-xs text-slate-500 font-medium">{claims.length} claims loaded</span>
      </div>

      {notice && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-bold text-xs uppercase tracking-wider text-slate-600">
            Warranty Claims Queue
          </div>
          {loading ? (
            <div className="p-6 text-xs text-slate-500">Loading claims...</div>
          ) : claims.length === 0 ? (
            <div className="p-6 text-xs text-slate-400">No warranty claims found.</div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
              {claims.map((c) => (
                <button
                  key={c.id}
                  onClick={() => selectClaim(c.id)}
                  className={`w-full text-left p-4 hover:bg-blue-50/40 transition ${
                    selected?.id === c.id ? 'bg-blue-50/70 border-l-4 border-l-[#0055b8]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-slate-900 font-mono">{c.claim_reference}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${STATUS_BADGE[c.status] || 'bg-slate-100'}`}>
                      {c.status}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-800 mt-1">{c.product_name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {c.organization?.name || 'Partner Organization'} · {c.submitted_by?.email || ''}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-5 space-y-5">
          {!selected ? (
            <div className="text-xs text-slate-400 py-16 text-center">
              Select a claim from the queue to inspect attachments, messages, and update resolution status.
            </div>
          ) : (
            <>
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div>
                  <span className="text-xs font-mono font-bold text-[#0055b8]">{selected.claim_reference}</span>
                  <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">{selected.product_name}</h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Serial: {selected.serial_number || '—'} · Invoice: {selected.invoice_number || '—'}
                  </p>
                </div>
                <span className={`text-xs font-bold px-2.5 py-1 rounded border ${STATUS_BADGE[selected.status] || ''}`}>
                  {selected.status}
                </span>
              </div>

              <div className="bg-slate-50 p-3.5 rounded-lg text-xs text-slate-700 leading-relaxed">
                {selected.description}
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Attachments ({(selected.photos?.length || 0) + (selected.invoices?.length || 0)})
                </h4>
                <div className="flex flex-wrap gap-2">
                  {[...(selected.photos || []), ...(selected.invoices || [])].map((att) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => handleOpenAttachment(att)}
                      className="text-xs px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold"
                    >
                      {att.kind}: {att.file_name}
                    </button>
                  ))}
                  {(selected.photos?.length || 0) + (selected.invoices?.length || 0) === 0 && (
                    <span className="text-xs text-slate-400">No attachments uploaded.</span>
                  )}
                </div>
              </div>

              {canEdit && (
                <form onSubmit={handleStatusUpdate} className="space-y-3 border-t border-slate-100 pt-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Update Resolution & Status</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <select
                      value={nextStatus}
                      onChange={(e) => setNextStatus(e.target.value)}
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold"
                    >
                      {STATUS_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={explanation}
                      onChange={(e) => setExplanation(e.target.value)}
                      placeholder="Short status explanation..."
                      className="rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Resolution / warranty decision notes..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                  >
                    Save Status Update
                  </button>
                </form>
              )}

              <div className="border-t border-slate-100 pt-4 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Communication History ({selected.messages?.length || 0})
                </h4>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {(selected.messages || []).map((m) => (
                    <div
                      key={m.id}
                      className={`p-2.5 rounded-lg text-xs ${
                        m.sender_type === 'ADMIN' ? 'bg-blue-50 text-slate-800 ml-6' : 'bg-slate-100 text-slate-800 mr-6'
                      }`}
                    >
                      <div className="font-bold text-[11px]">{m.sender_name} ({m.sender_type})</div>
                      <div className="mt-0.5">{m.body}</div>
                    </div>
                  ))}
                </div>
                {canEdit && (
                  <form onSubmit={handleSendMessage} className="flex gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      placeholder="Reply to partner organization..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={busy || !replyText.trim()}
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                    >
                      Send
                    </button>
                  </form>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
