/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { History, ShieldAlert, CheckCircle2, Trash2, Shield, Calendar, RefreshCw } from 'lucide-react';
import { AuthLog } from '../types.js';

interface RequestAuditLogsProps {
  logs: AuthLog[];
  onClearLogs: () => Promise<void>;
  onRefreshLogs: () => Promise<void>;
  usingFallback?: boolean;
}

export default function RequestAuditLogs({ logs, onClearLogs, onRefreshLogs, usingFallback }: RequestAuditLogsProps) {
  const [clearing, setClearing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const handleClear = async () => {
    if (confirm('Clear all request audit history from the database? This cannot be undone.')) {
      setClearing(true);
      await onClearLogs();
      setClearing(false);
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await onRefreshLogs();
    setRefreshing(false);
  };

  return (
    <div id="request-audit-logs-panel" className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 transition-all">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
            <History className="w-5 h-5 text-indigo-500" />
            <span>Secure Authentication Audit Logs</span>
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Real-time chronological stream of requested transactions, illustrating live status feedback.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {usingFallback && (
            <span className="bg-slate-100 text-slate-600 text-[10px] font-semibold px-2 py-0.5 rounded border border-gray-200">
              Sandbox Buffer
            </span>
          )}
          <button
            onClick={handleRefresh}
            disabled={refreshing || clearing}
            className="p-1.5 hover:bg-gray-100 rounded-md transition-colors text-gray-400 hover:text-gray-605 disabled:opacity-50"
            title="Refresh Logs"
            id="btn-refresh-logs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-indigo-600' : ''}`} />
          </button>
          
          <button
            onClick={handleClear}
            disabled={clearing || logs.length === 0}
            className="text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2.5 py-1.5 rounded-lg border border-transparent hover:border-rose-150 transition-colors flex items-center gap-1 disabled:opacity-50"
            id="btn-clear-logs"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{clearing ? 'Clearing...' : 'Clear Audit'}</span>
          </button>
        </div>
      </div>

      {logs.length === 0 ? (
        <div className="text-center py-10 border border-dashed border-gray-250 rounded-lg">
          <Shield className="w-8 h-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-600">No Authentication Activity</p>
          <p className="text-xs text-gray-400 mt-0.5">Use the request simulator playground to test dynamic API queries.</p>
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[350px] overflow-y-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-gray-100 font-semibold text-gray-450 uppercase tracking-wider bg-gray-50/70 sticky top-0 backdrop-blur z-10">
                <th className="py-2 px-3">Timestamp</th>
                <th className="py-2 px-3">Protected Route</th>
                <th className="py-2 px-3">Auth Key Mask</th>
                <th className="py-2 px-3">Detected Client</th>
                <th className="py-2 px-3">Decision Badge</th>
                <th className="py-2 px-3">Origin IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 font-medium">
              {logs.map((log) => {
                const isAllowed = log.status === 'allowed';
                return (
                  <tr key={log._id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="py-3 px-3 text-gray-450 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-gray-350 shrink-0" />
                        <span>{new Date(log.timestamp).toLocaleTimeString()}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-1 font-mono text-[11px]">
                        <span className={`px-1 py-0.5 rounded font-bold ${
                          log.method === 'GET' ? 'bg-indigo-50 text-indigo-700' :
                          log.method === 'POST' ? 'bg-emerald-50 text-emerald-700' :
                          log.method === 'PUT' ? 'bg-blue-50 text-blue-700' : 'bg-rose-50 text-rose-700'
                        }`}>
                          {log.method}
                        </span>
                        <span className="text-gray-700 truncate max-w-[120px]" title={log.endpoint}>{log.endpoint}</span>
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-gray-600">
                      {log.keyMasked}
                    </td>
                    <td className="py-3 px-3 font-semibold text-gray-900 max-w-[120px] truncate" title={log.keyName || 'Unknown Auth Source'}>
                      {log.keyName || <span className="text-gray-400 font-normal">None Selected</span>}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-col gap-0.5">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold w-fit ${
                          isAllowed 
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                            : 'bg-rose-50 text-rose-700 border border-rose-200'
                        }`}>
                          {isAllowed ? <CheckCircle2 className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
                          <span>{isAllowed ? 'Allowed' : 'Denied'}</span>
                        </span>
                        {log.reason && !isAllowed && (
                          <span className="text-[10px] font-normal text-rose-500/90 whitespace-normal leading-tight block max-w-[150px]">
                            {log.reason}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-gray-450 whitespace-nowrap">
                      {log.ip}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
