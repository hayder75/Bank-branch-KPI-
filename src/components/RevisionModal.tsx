import React, { useState } from 'react';
import { X, AlertTriangle, ShieldCheck, History } from 'lucide-react';
import { CalculatedBranchKpi } from '../types';
import { formatValue } from '../utils/calculations';
import { useApp } from '../context/AppContext';

interface RevisionModalProps {
  branchKpi: CalculatedBranchKpi;
  onClose: () => void;
}

export const RevisionModal: React.FC<RevisionModalProps> = ({ branchKpi, onClose }) => {
  const { requestCommitmentRevision, showToast } = useApp();
  const { commitment, kpi, branch } = branchKpi;

  const [newValue, setNewValue] = useState<string>(commitment.committedValue.toString());
  const [reason, setReason] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(newValue);
    if (isNaN(num) || num <= 0) {
      setError('Please enter a valid positive target number.');
      return;
    }
    if (!reason.trim() || reason.trim().length < 8) {
      setError('A justification reason is required (min 8 characters).');
      return;
    }

    requestCommitmentRevision(commitment.id, num, reason.trim());
    showToast('Target revision request submitted and logged.', 'success');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full max-h-[90vh] overflow-y-auto p-5 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Revise Weekly Target
            </h3>
            <p className="text-xs text-slate-500">
              {branch.name} • {kpi.name}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-100">
              <span className="text-[10px] text-slate-400 font-bold uppercase block">Current Target</span>
              <span className="text-sm font-bold text-slate-800 mt-0.5 block">
                {formatValue(commitment.committedValue, kpi)}
              </span>
            </div>

            <div>
              <label className="text-[10px] text-slate-500 font-bold uppercase block mb-1">
                New Target ({kpi.unit})
              </label>
              <input
                id="new-commitment-value"
                type="number"
                step="any"
                value={newValue}
                onChange={(e) => {
                  setNewValue(e.target.value);
                  setError(null);
                }}
                className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl font-bold text-slate-900 focus:outline-none focus:border-blue-500"
                placeholder="Enter revised target"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Revision Reason / Justification <span className="text-rose-500">*</span>
            </label>
            <textarea
              id="revision-reason"
              rows={2}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError(null);
              }}
              className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl text-slate-900 focus:outline-none focus:border-blue-500 resize-none"
              placeholder="E.g., Institutional client commitment received on Wednesday..."
              required
            />
          </div>

          {error && (
            <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-600 font-medium">
              {error}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              id="confirm-revision-btn"
              type="submit"
              className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition cursor-pointer"
            >
              Submit Revision
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
