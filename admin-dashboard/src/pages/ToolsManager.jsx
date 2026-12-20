import React, { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const SELECTOR_TYPES = ['PRODUCT_SELECTOR', 'REVERSE_TRACK', 'RUBBER_PAD'];

export default function ToolsManager() {
  const { role } = useAuth();
  const canEdit = ['SUPER_ADMIN', 'CONTENT_ADMIN'].includes(role);

  const [rules, setRules] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [selectedConfig, setSelectedConfig] = useState(null);
  const [coeffJson, setCoeffJson] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [ruleForm, setRuleForm] = useState({
    tool_type: 'PRODUCT_SELECTOR',
    equipment_make: '',
    equipment_model: '',
    product_type: 'tires',
    application: '',
    recommended_product_ids: '',
    notes: '',
  });

  const loadData = async () => {
    setError('');
    try {
      const [rulesRes, cfgRes] = await Promise.all([
        api.get('/admin/tools/fitment-rules'),
        api.get('/admin/tools/calculators'),
      ]);
      setRules(Array.isArray(rulesRes.data) ? rulesRes.data : []);
      setConfigs(Array.isArray(cfgRes.data) ? cfgRes.data : []);
    } catch (err) {
      setError(err.message || 'Failed to load tools configuration.');
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateRule = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    setError('');
    setNotice('');
    try {
      const ids = ruleForm.recommended_product_ids
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await api.post('/admin/tools/fitment-rules', {
        ...ruleForm,
        recommended_product_ids: ids,
      });
      setNotice('Selector fitment rule saved.');
      setRuleForm({ ...ruleForm, equipment_make: '', equipment_model: '', application: '', recommended_product_ids: '', notes: '' });
      loadData();
    } catch (err) {
      setError(err.message || 'Failed to create fitment rule.');
    }
  };

  const handleEditConfig = (cfg) => {
    setSelectedConfig(cfg);
    setCoeffJson(JSON.stringify(cfg.coefficients || {}, null, 2));
    setNotice('');
    setError('');
  };

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    if (!selectedConfig || !canEdit) return;
    setError('');
    setNotice('');
    try {
      const parsed = JSON.parse(coeffJson);
      await api.put(`/admin/tools/calculators/${selectedConfig.tool_type}`, {
        formula_configured: true,
        dropdown_options: selectedConfig.dropdown_options || {},
        bounds: selectedConfig.bounds || {},
        coefficients: parsed,
        safety_information: selectedConfig.safety_information || [],
        specification_notes: selectedConfig.specification_notes || '',
        is_active: true,
      });
      setNotice(`Updated coefficients for ${selectedConfig.tool_type}.`);
      loadData();
    } catch (err) {
      setError(err.message || 'Invalid JSON or failed to save calculator config.');
    }
  };

  return (
    <div className="space-y-6">
      {notice && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Calculator Formula Configurations</h3>
          <div className="space-y-2">
            {configs.map((c) => (
              <div key={c.tool_type} className="flex items-center justify-between p-3 rounded-lg border border-slate-200 bg-slate-50">
                <div>
                  <div className="text-xs font-bold text-slate-900">{c.tool_type}</div>
                  <div className="text-[11px] text-slate-500">v{c.version} · {c.formula_configured ? 'Active' : 'Disabled'}</div>
                </div>
                <button
                  onClick={() => handleEditConfig(c)}
                  className="text-xs font-bold text-[#0055b8] hover:underline"
                >
                  {canEdit ? 'Configure' : 'View'}
                </button>
              </div>
            ))}
          </div>

          {selectedConfig && (
            <form onSubmit={handleSaveConfig} className="space-y-2 pt-2 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-700">Coefficients JSON ({selectedConfig.tool_type})</div>
              <textarea
                rows={8}
                value={coeffJson}
                onChange={(e) => setCoeffJson(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-2 font-mono text-[11px]"
                readOnly={!canEdit}
              />
              {canEdit && (
                <button type="submit" className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white">
                  Save Formula Config
                </button>
              )}
            </form>
          )}
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
          <h3 className="text-sm font-bold text-slate-900">Selector Fitment Rules ({rules.length})</h3>
          {canEdit && (
            <form onSubmit={handleCreateRule} className="space-y-2">
              <select value={ruleForm.tool_type} onChange={(e) => setRuleForm({ ...ruleForm, tool_type: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs">
                {SELECTOR_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-2">
                <input value={ruleForm.equipment_make} onChange={(e) => setRuleForm({ ...ruleForm, equipment_make: e.target.value })} placeholder="Equipment Make" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
                <input value={ruleForm.equipment_model} onChange={(e) => setRuleForm({ ...ruleForm, equipment_model: e.target.value })} placeholder="Equipment Model" className="rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              </div>
              <input value={ruleForm.application} onChange={(e) => setRuleForm({ ...ruleForm, application: e.target.value })} placeholder="Application" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <input value={ruleForm.recommended_product_ids} onChange={(e) => setRuleForm({ ...ruleForm, recommended_product_ids: e.target.value })} placeholder="Recommended Product CUIDs (comma-separated)" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs" />
              <button type="submit" className="rounded-lg bg-[#0055b8] px-4 py-2 text-xs font-bold text-white">
                Add Fitment Rule
              </button>
            </form>
          )}
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {rules.map((r) => (
              <div key={r.id} className="p-3 rounded-lg border border-slate-200 text-xs">
                <div className="font-bold text-slate-800">{r.tool_type} — {r.equipment_make || ''} {r.equipment_model || 'General'}</div>
                <div className="text-slate-500 mt-0.5">Products: {(r.recommended_product_ids || []).length} · Active: {r.is_active ? 'Yes' : 'No'}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
