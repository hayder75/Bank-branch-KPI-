import React, { useState, useMemo } from 'react';
import { Shield, Search, Lock } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const AuditTrailView: React.FC = () => {
  const { auditLogs } = useApp();
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [actionFilter, setActionFilter] = useState<string>('ALL');

  const filteredLogs = useMemo(() => {
    return auditLogs.filter(log => {
      if (actionFilter !== 'ALL' && !log.action.includes(actionFilter)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          log.userName.toLowerCase().includes(q) ||
          log.action.toLowerCase().includes(q) ||
          log.details.toLowerCase().includes(q) ||
          log.entityType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [auditLogs, actionFilter, searchQuery]);

  return (
    <div className="space-y-5 w-full pb-12">

      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-1">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center shrink-0">
              <Shield className="w-[18px] h-[18px] text-white" />
            </span>
            Audit Trail
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1.5">
            Immutable activity trail tracking all commitment entries, revisions, daily progress, and supervisory flags.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300 w-fit">
          <Lock className="w-3.5 h-3.5" />
          Append-Only · Tamper Proof
        </span>
      </div>

      {/* Filter bar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl p-3.5 border border-slate-200/80 dark:border-slate-800 shadow-card flex flex-wrap gap-2.5 items-center justify-between">
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by user, action, branch..."
            className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition"
          />
        </div>

        <label className="flex items-center gap-2 h-9 pl-3 pr-1.5 bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-xs cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 transition">
          <span className="text-slate-400 font-medium">Action</span>
          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="bg-transparent font-semibold text-xs text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer pr-0.5"
          >
            <option value="ALL">All Actions</option>
            <option value="COMMITMENT">Commitment Operations</option>
            <option value="DAILY_PROGRESS">Daily Progress Entries</option>
            <option value="NOTE">Notes & Flags</option>
            <option value="REPORTING_PERIOD">Reporting Period Lifecycle</option>
          </select>
        </label>
      </div>

      {/* Logs table */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 text-[10px] uppercase tracking-wider font-bold text-slate-400">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-3">Actor</th>
                <th className="py-3 px-3">Action</th>
                <th className="py-3 px-3">Entity</th>
                <th className="py-3 px-4">Details & Reason</th>
                <th className="py-3 px-3">IP Address</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 text-slate-400 font-mono text-[11px] whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}{' '}
                    <span className="text-[10px] block opacity-70">{new Date(log.createdAt).toLocaleDateString()}</span>
                  </td>

                  <td className="py-3 px-3 font-bold text-slate-800 dark:text-slate-200">
                    {log.userName}
                  </td>

                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700">
                      {log.action}
                    </span>
                  </td>

                  <td className="py-3 px-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {log.entityType} #{log.entityId}
                  </td>

                  <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                    <p>{log.details}</p>
                    {(log.oldState || log.newState) && (
                      <div className="mt-1.5 text-[10px] font-mono bg-slate-50 dark:bg-slate-800 p-2 rounded-md text-slate-500 dark:text-slate-400 space-y-0.5">
                        {log.oldState && <div>Old: {log.oldState}</div>}
                        {log.newState && <div>New: {log.newState}</div>}
                      </div>
                    )}
                  </td>

                  <td className="py-3 px-3 font-mono text-[11px] text-slate-400">
                    {log.ipAddress}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
};
