/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { Shield, Server, RefreshCw, Key, History, Activity, Terminal } from 'lucide-react';
import { ApiKey, AuthLog, ConnectionStatus } from './types.js';
import DbStatusPanel from './components/DbStatusPanel.js';
import KeyManager from './components/KeyManager.js';
import RequestSandbox from './components/RequestSandbox.js';
import RequestAuditLogs from './components/RequestAuditLogs.js';

export default function App() {
  const [dbStatus, setDbStatus] = useState<ConnectionStatus>({
    connected: false,
    usingFallback: true
  });
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [logs, setLogs] = useState<AuthLog[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [syncing, setSyncing] = useState<boolean>(false);

  // Core API Fetchers
  const fetchDbStatus = async () => {
    try {
      const response = await fetch('/api/db-status');
      const data = await response.json();
      setDbStatus(data);
    } catch (err) {
      console.error('Failed to resolve mongo db connection status:', err);
    }
  };

  const fetchKeys = async () => {
    try {
      const response = await fetch('/api/api-keys');
      const data = await response.json();
      if (data.success) {
        setKeys(data.keys);
      }
    } catch (err) {
      console.error('Failed to query api keys from server:', err);
    }
  };

  const fetchLogs = async () => {
    try {
      const response = await fetch('/api/auth-logs');
      const data = await response.json();
      if (data.success) {
        setLogs(data.logs);
      }
    } catch (err) {
      console.error('Failed to query request auth logs from server:', err);
    }
  };

  // Aggregated Initial Sync
  const performSystemSync = async (silent = false) => {
    if (!silent) setSyncing(true);
    await Promise.all([
      fetchDbStatus(),
      fetchKeys(),
      fetchLogs()
    ]);
    if (!silent) setSyncing(false);
  };

  useEffect(() => {
    const triggerBoot = async () => {
      setLoading(true);
      await performSystemSync();
      setLoading(false);
    };
    triggerBoot();

    // Auto-poll logs and keys every 10 seconds for real-time responsiveness
    const interval = setInterval(() => {
      performSystemSync(true);
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  // API Mutating Actions
  const handleCreateKey = async (name: string) => {
    try {
      const response = await fetch('/api/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await response.json();
      if (data.success) {
        // Optimistically add or full sync
        setKeys(prev => [...prev, data.key]);
        // Log locally if in fallback
        if (data.usingFallback) {
          await fetchLogs();
        }
      }
    } catch (err) {
      console.error('Failed to insert new authentication credential:', err);
    }
  };

  const handleToggleKeyStatus = async (id: string, currentStatus: 'active' | 'inactive') => {
    const nextStatus = currentStatus === 'active' ? 'inactive' : 'active';
    try {
      const response = await fetch(`/api/api-keys/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await response.json();
      if (data.success) {
        setKeys(prev => prev.map(k => k._id === id ? { ...k, status: nextStatus } : k));
      }
    } catch (err) {
      console.error('Failed to toggle API key activation status:', err);
    }
  };

  const handleDeleteKey = async (id: string) => {
    try {
      const response = await fetch(`/api/api-keys/${id}`, {
        method: 'DELETE',
      });
      const data = await response.json();
      if (data.success) {
        setKeys(prev => prev.filter(k => k._id !== id));
      }
    } catch (err) {
      console.error('Failed to delete authenticating credential document:', err);
    }
  };

  const handleClearLogs = async () => {
    try {
      const response = await fetch('/api/auth-logs/clear', {
        method: 'POST',
      });
      const data = await response.json();
      if (data.success) {
        setLogs([]);
      }
    } catch (err) {
      console.error('Failed to wipe request history database logs:', err);
    }
  };

  // Summarize usage metrics
  const activeKeysCount = keys.filter(k => k.status === 'active').length;
  const totalRequestsLogged = logs.length;
  const successRequestRatio = logs.length > 0 
    ? Math.round((logs.filter(l => l.status === 'allowed').length / logs.length) * 100) 
    : 100;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center">
        <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin mb-4" />
        <h1 className="text-sm font-semibold text-gray-700 animate-pulse">Initializing API Security Console...</h1>
        <p className="text-xs text-gray-400 mt-1">Connecting to MongoDB Atlas Cluster</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-gray-900 flex flex-col" id="applet-viewport">
      {/* Upper Navigation Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-indigo-600 text-white p-2 rounded-xl shadow-md shadow-indigo-100">
              <Shield className="w-5.5 h-5.5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-gray-900 tracking-tight font-sans">
                MongoDB API Key Authenticator
              </h1>
              <p className="text-[11px] text-gray-500 font-medium">
                Node.js Express Server Gateway • Database Authorization
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-gray-500 bg-gray-50 border border-gray-200 px-3 py-1.5 rounded-lg">
              <Server className="w-3.5 h-3.5 text-indigo-500 animate-pulse" />
              <span>Node Environment: <strong>Development</strong></span>
            </div>

            <button
              onClick={() => performSystemSync()}
              disabled={syncing}
              className="bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold px-3 py-1.5 rounded-lg border border-gray-300 flex items-center gap-1.5 transition-colors disabled:opacity-50"
              id="btn-global-refresh"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>{syncing ? 'Syncing...' : 'Sync Live'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        
        {/* Core Operational Matrix Overview Widgets */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Active Keys in Registry</p>
              <p className="text-2.5xl font-bold font-mono text-gray-900">{activeKeysCount} <span className="text-xs font-sans text-gray-400">/ {keys.length} total</span></p>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 text-indigo-650">
              <Key className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Requests Recorded</p>
              <p className="text-2.5xl font-bold font-mono text-gray-900">{totalRequestsLogged}</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 text-emerald-650">
              <Activity className="w-6 h-6" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex items-center justify-between">
            <div className="space-y-1">
              <p className="text-xs text-gray-400 font-semibold uppercase tracking-wider">Auth Verification Success</p>
              <p className="text-2.5xl font-bold font-mono text-indigo-600">{successRequestRatio}%</p>
            </div>
            <div className="p-3 rounded-xl bg-violet-50 text-violet-650">
              <Terminal className="w-6 h-6" />
            </div>
          </div>
        </div>

        {/* Modular responsive Grid sections */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Data setup guides and keys table */}
          <div className="lg:col-span-6 space-y-8">
            <DbStatusPanel 
              status={dbStatus} 
              onRefresh={async () => {
                const res = await fetch('/api/db-status');
                const data = await res.json();
                setDbStatus(data);
                await fetchKeys();
                await fetchLogs();
              }}
            />

            <KeyManager 
              keys={keys}
              onCreateKey={handleCreateKey}
              onToggleStatus={handleToggleKeyStatus}
              onDeleteKey={handleDeleteKey}
              usingFallback={dbStatus.usingFallback}
            />
          </div>

          {/* Right Column: API requests Sandbox and log history */}
          <div className="lg:col-span-6 space-y-8">
            <RequestSandbox 
              keys={keys}
              onTriggerLogRefresh={fetchLogs}
            />

            <RequestAuditLogs 
              logs={logs}
              onClearLogs={handleClearLogs}
              onRefreshLogs={fetchLogs}
              usingFallback={dbStatus.usingFallback}
            />
          </div>

        </div>
      </main>

      {/* Footer System Details */}
      <footer className="bg-white border-t border-gray-200 py-6 text-center text-xs text-gray-400 font-medium">
        <p>© 2026 MongoDB API Key Security validation Engine. Sandbox caching initialized automatically.</p>
        <p className="mt-1 font-mono text-[10px]">Cloud Node v20.x • MongoDB Wire protocol v4 • Port 3000 Ingress Routing</p>
      </footer>
    </div>
  );
}
