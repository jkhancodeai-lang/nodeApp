/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Key, Plus, Copy, Check, Trash2, Power, Eye, EyeOff } from 'lucide-react';
import { ApiKey } from '../types.js';

interface KeyManagerProps {
  keys: ApiKey[];
  onCreateKey: (name: string) => Promise<void>;
  onToggleStatus: (id: string, currentStatus: 'active' | 'inactive') => Promise<void>;
  onDeleteKey: (id: string) => Promise<void>;
  usingFallback?: boolean;
}

export default function KeyManager({ keys, onCreateKey, onToggleStatus, onDeleteKey, usingFallback }: KeyManagerProps) {
  const [newKeyName, setNewKeyName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [visibleKeys, setVisibleKeys] = useState<{ [id: string]: boolean }>({});

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const toggleVisibility = (id: string) => {
    setVisibleKeys(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setSubmitting(true);
    try {
      await onCreateKey(newKeyName);
      setNewKeyName('');
    } catch (err) {
      console.error(err);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="key-manager-panel" className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 transition-all">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-6">
        <div>
          <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
            <Key className="w-5 h-5 text-indigo-500" />
            <span>API Access Keys</span>
          </h2>
          <p className="text-xs text-gray-500 mt-1">
            Keys generated are stored securely. Use them to authenticate payloads against the remote validation filters.
          </p>
        </div>
        
        {usingFallback && (
          <span className="self-start sm:self-auto bg-amber-50 text-amber-700 text-[10px] font-semibold px-2 py-0.5 rounded-full border border-amber-200/50">
            Sandbox Storage Fallback
          </span>
        )}
      </div>

      {/* Generate Key Form */}
      <form onSubmit={handleCreate} className="flex gap-2 mb-6" id="form-create-key">
        <input
          type="text"
          value={newKeyName}
          onChange={(e) => setNewKeyName(e.target.value)}
          placeholder="e.g. Production Mobile App Client"
          maxLength={40}
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500 placeholder:text-gray-400"
          disabled={submitting}
        />
        <button
          type="submit"
          className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg px-4 py-2 text-sm flex items-center gap-1.5 transition-colors disabled:opacity-50"
          disabled={submitting || !newKeyName.trim()}
          id="btn-create-key"
        >
          <Plus className="w-4 h-4" />
          <span>{submitting ? 'Generating...' : 'Generate Key'}</span>
        </button>
      </form>

      {/* Key List */}
      {keys.length === 0 ? (
        <div className="text-center py-8 border border-dashed border-gray-200 rounded-lg">
          <Key className="w-8 h-8 text-gray-300 mx-auto mb-2" />
          <p className="text-sm font-medium text-gray-600">No API Keys Generated</p>
          <p className="text-xs text-gray-400 mt-0.5">Create your very first live authenticating credential above.</p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm border-collapse">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-semibold text-gray-400 uppercase tracking-wider bg-gray-50/70">
                <th className="py-3 px-4">Client Name</th>
                <th className="py-3 px-4">API Secret Token</th>
                <th className="py-3 px-4">Usage Count</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {keys.map((k) => {
                const isKeyVisible = visibleKeys[k._id!] || false;
                const formattedKey = isKeyVisible
                  ? k.key
                  : `${k.key.slice(0, 12)}...${k.key.slice(-4)}`;

                return (
                  <tr key={k._id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="py-4 px-4 font-semibold text-gray-900 max-w-[150px] truncate">
                      <div className="flex flex-col">
                        <span>{k.name}</span>
                        <span className="text-[10px] text-gray-400 font-normal">
                          Created {new Date(k.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </td>
                    <td className="py-4 px-4 font-mono text-xs text-gray-600">
                      <div className="flex items-center gap-2">
                        <span className="bg-gray-100 px-2 py-1 rounded select-all">
                          {formattedKey}
                        </span>
                        <button
                          onClick={() => toggleVisibility(k._id!)}
                          className="p-1 hover:bg-gray-200 rounded text-gray-400 hover:text-gray-600 transition-colors"
                          title={isKeyVisible ? "Hide Key" : "Reveal Key"}
                        >
                          {isKeyVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => handleCopy(k.key, k._id!)}
                          className={`p-1 rounded transition-colors ${
                            copiedId === k._id ? 'bg-emerald-100 text-emerald-600' : 'hover:bg-gray-200 text-gray-400 hover:text-gray-600'
                          }`}
                          title="Copy to Clipboard"
                        >
                          {copiedId === k._id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        </button>
                      </div>
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex flex-col">
                        <span className="font-semibold text-gray-800 text-xs">{k.totalRequests} requests</span>
                        {k.lastUsedAt ? (
                          <span className="text-[10px] text-emerald-600">
                            Last active: {new Date(k.lastUsedAt).toLocaleTimeString()}
                          </span>
                        ) : (
                          <span className="text-[10px] text-gray-400">Never active</span>
                        )}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {/* Toggle Status Button */}
                        <button
                          onClick={() => onToggleStatus(k._id!, k.status)}
                          className={`px-2 py-1 rounded text-xs font-semibold flex items-center gap-1 border transition-all ${
                            k.status === 'active'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                          }`}
                          title={k.status === 'active' ? 'Click to Revoke / Deactivate' : 'Click to Reactivate'}
                        >
                          <Power className="w-3 h-3" />
                          <span>{k.status === 'active' ? 'Active' : 'Revoked'}</span>
                        </button>

                        {/* Delete Button */}
                        <button
                          onClick={() => {
                            if (confirm(`Are you sure you want to delete '${k.name}'? This actions deletes the document from Atlas collections irreversibly.`)) {
                              onDeleteKey(k._id!);
                            }
                          }}
                          className="p-1.5 text-gray-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors border border-transparent hover:border-rose-100"
                          title="Delete Key"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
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
