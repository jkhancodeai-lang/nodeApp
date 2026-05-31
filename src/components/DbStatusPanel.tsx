/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Database, RefreshCw, AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { ConnectionStatus } from '../types.js';

interface DbStatusPanelProps {
  status: ConnectionStatus;
  onRefresh: () => Promise<void>;
}

export default function DbStatusPanel({ status, onRefresh }: DbStatusPanelProps) {
  const [reconnecting, setReconnecting] = useState(false);

  const handleReconnect = async () => {
    setReconnecting(true);
    await onRefresh();
    setReconnecting(false);
  };

  return (
    <div id="db-status-panel" className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 transition-all">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className={`p-2.5 rounded-lg ${status.connected ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'}`}>
            <Database className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-gray-900 font-sans">Database Engine Status</h2>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className={`w-2 h-2 rounded-full ${status.connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400 animate-pulse'}`} />
              <p className="text-xs font-medium text-gray-500">
                {status.connected ? 'Connected to MongoDB Atlas' : 'Running on Local Sandbox Fallback'}
              </p>
            </div>
          </div>
        </div>
        <button
          onClick={handleReconnect}
          disabled={reconnecting}
          className="p-1.5 hover:bg-gray-100 rounded-md transition-colors text-gray-400 hover:text-gray-600 disabled:opacity-50"
          title="Retry Connection"
          id="btn-reconnect"
        >
          <RefreshCw className={`w-4 h-4 ${reconnecting ? 'animate-spin text-indigo-600' : ''}`} />
        </button>
      </div>

      {status.connected ? (
        <div className="bg-emerald-50/60 border border-emerald-100 rounded-lg p-3.5 flex gap-3 text-emerald-800">
          <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
          <div className="text-xs">
            <p className="font-semibold text-emerald-950">Active Connection Established</p>
            <p className="mt-0.5 text-emerald-800/90 font-mono">
              Database: <span className="font-semibold bg-emerald-100 px-1 py-0.5 rounded text-emerald-950">{status.databaseName}</span>
            </p>
            <p className="mt-1 text-emerald-700/80">
              API keys are currently stored and queried live from your MongoDB Atlas collections.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5 flex gap-3 text-amber-800">
            <ShieldAlert className="w-5 h-5 shrink-0 text-amber-600" />
            <div className="text-xs">
              <p className="font-semibold text-amber-950">No Live MongoDB Connection</p>
              <p className="mt-0.5 text-amber-800/90">
                {status.error || 'The MONGODB_URI secret is missing or incorrect.'}
              </p>
              <p className="mt-1 text-amber-700 font-semibold bg-amber-100/60 p-1.5 rounded border border-amber-200/50">
                💡 Sandbox Mode Active: An auto-simulated cache is provided so you can generate, toggle, and trigger authenticated requests without crashing.
              </p>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs text-slate-700-deep">
            <div className="flex items-center gap-1.5 text-slate-900 font-semibold mb-1">
              <AlertCircle className="w-4 h-4 text-indigo-500" />
              <span>How to connect to MongoDB Atlas:</span>
            </div>
            <ol className="list-decimal pl-4 space-y-1 text-gray-600">
              <li>
                Create a database on <a href="https://www.mongodb.com/cloud/atlas" target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">MongoDB Atlas</a> and whitelist access.
              </li>
              <li>
                Copy the connection string (e.g., <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-800">mongodb+srv://...</code>).
              </li>
              <li>
                Open the <strong>Settings (Secrets Engine)</strong> menu in Google AI Studio.
              </li>
              <li>
                Add a new Secret named <code className="bg-gray-100 px-1 py-0.5 rounded text-gray-800 font-mono font-semibold">MONGODB_URI</code> containing your connection string.
              </li>
              <li>
                Click the refresh icon on this panel to initialize the live data sync.
              </li>
            </ol>
          </div>
        </div>
      )}
    </div>
  );
}
