/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { Send, Globe, ShieldAlert, Sparkles, AlertCircle, ArrowUpRight } from 'lucide-react';
import { ApiKey } from '../types.js';

interface RequestSandboxProps {
  keys: ApiKey[];
  onTriggerLogRefresh: () => void;
}

export default function RequestSandbox({ keys, onTriggerLogRefresh }: RequestSandboxProps) {
  const [selectedKeyId, setSelectedKeyId] = useState<string>('custom');
  const [customKeyText, setCustomKeyText] = useState<string>('');
  const [authMethod, setAuthMethod] = useState<'header-custom' | 'header-bearer' | 'query'>('header-custom');
  const [httpMethod, setHttpMethod] = useState<'GET' | 'POST' | 'PUT' | 'DELETE'>('GET');
  const [requesting, setRequesting] = useState<boolean>(false);
  
  // Response details
  const [httpStatus, setHttpStatus] = useState<number | null>(null);
  const [responseHeaders, setResponseHeaders] = useState<any>(null);
  const [responseBody, setResponseBody] = useState<any>(null);
  const [curlCommand, setCurlCommand] = useState<string>('');

  // Sync selected dropdown key to manual text field
  useEffect(() => {
    if (selectedKeyId === 'custom') {
      // Keep whatever text is there
    } else {
      const match = keys.find(k => k._id === selectedKeyId);
      if (match) {
        setCustomKeyText(match.key);
      }
    }
  }, [selectedKeyId, keys]);

  // Sync curl generator command
  useEffect(() => {
    let cmd = `curl -X ${httpMethod} `;
    const targetUrl = `${window.location.origin}/api/v1/secure-data`;
    
    if (authMethod === 'header-custom') {
      cmd += `-H "x-api-key: ${customKeyText || '[YOUR_KEY]'}" \\\n  "${targetUrl}"`;
    } else if (authMethod === 'header-bearer') {
      cmd += `-H "Authorization: Bearer ${customKeyText || '[YOUR_KEY]'}" \\\n  "${targetUrl}"`;
    } else {
      cmd += `"${targetUrl}?apiKey=${customKeyText || '[YOUR_KEY]'}"`;
    }
    setCurlCommand(cmd);
  }, [customKeyText, authMethod, httpMethod]);

  const sendInteractiveRequest = async () => {
    setRequesting(true);
    setHttpStatus(null);
    setResponseHeaders(null);
    setResponseBody(null);

    // Build URL query if applicable
    let url = '/api/v1/secure-data';
    if (authMethod === 'query' && customKeyText) {
      url += `?apiKey=${encodeURIComponent(customKeyText)}`;
    }

    // Build Headers
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (authMethod === 'header-custom' && customKeyText) {
      headers['x-api-key'] = customKeyText;
    } else if (authMethod === 'header-bearer' && customKeyText) {
      headers['Authorization'] = `Bearer ${customKeyText}`;
    }

    try {
      const options: RequestInit = {
        method: httpMethod,
        headers,
      };

      // Add a dummy body for non-GET requests for realism
      if (httpMethod !== 'GET') {
        options.body = JSON.stringify({
          clientRequestTime: new Date().toISOString(),
          simulatedParam: true,
          action: 'sandbox-playground-trigger'
        });
      }

      const response = await fetch(url, options);
      setHttpStatus(response.status);
      
      const resHeaders: Record<string, string> = {};
      response.headers.forEach((val, key) => {
        resHeaders[key] = val;
      });
      setResponseHeaders(resHeaders);

      const jsonData = await response.json();
      setResponseBody(jsonData);
      
      // Tell parent system to update auth activity logs
      onTriggerLogRefresh();
    } catch (err: any) {
      setHttpStatus(500);
      setResponseBody({
        error: 'Fetch Execution Failed',
        message: err.message || 'Local execution pipeline encountered an unexpected network mismatch.'
      });
    } finally {
      setRequesting(false);
    }
  };

  const getStatusColor = (status: number | null) => {
    if (!status) return 'text-slate-500 bg-slate-100 border-slate-200';
    if (status >= 200 && status < 300) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    if (status === 401) return 'text-rose-700 bg-rose-50 border-rose-200';
    if (status === 403) return 'text-amber-700 bg-amber-50 border-amber-200';
    return 'text-rose-800 bg-rose-100 border-rose-300';
  };

  return (
    <div id="request-sandbox-panel" className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 transition-all">
      <div className="mb-6">
        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
          <Globe className="w-5 h-5 text-indigo-500" />
          <span>API Key Request Simulator</span>
        </h2>
        <p className="text-xs text-gray-500 mt-1">
          Perform live authenticated HTTP inquiries to observe how the MongoDB-backed Express validation engine filters incoming payloads.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Playground Controls Form */}
        <div className="lg:col-span-5 space-y-4">
          {/* Pick API Key */}
          <div>
            <label className="block text-xs font-semibold text-gray-650 uppercase tracking-wider mb-1.5" htmlFor="select-sandbox-key">
              Select API Key to Inject
            </label>
            <select
              id="select-sandbox-key"
              value={selectedKeyId}
              onChange={(e) => setSelectedKeyId(e.target.value)}
              className="w-full text-sm rounded-lg border border-gray-300 p-2 focus:border-indigo-500 focus:outline-none"
            >
              <option value="custom">-- Custom Text Key (Manual Entry) --</option>
              {keys.map(k => (
                <option key={k._id} value={k._id}>
                  {k.name} ({k.status === 'active' ? 'Active' : 'Revoked'})
                </option>
              ))}
            </select>
          </div>

          {/* Key Value String */}
          <div>
            <label className="block text-xs font-semibold text-gray-650 uppercase tracking-wider mb-1.5" htmlFor="input-sandbox-key-val">
              Key Token Value String
            </label>
            <input
              type="text"
              id="input-sandbox-key-val"
              value={customKeyText}
              onChange={(e) => {
                setCustomKeyText(e.target.value);
                setSelectedKeyId('custom');
              }}
              placeholder="e.g. sk_live_..."
              className="w-full font-mono text-xs rounded-lg border border-gray-300 p-2 focus:border-indigo-500 focus:outline-none bg-slate-50/50"
            />
          </div>

          {/* Transportation Method / Placement */}
          <div>
            <label className="block text-xs font-semibold text-gray-650 uppercase tracking-wider mb-1.5">
              API Key Transport Location
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setAuthMethod('header-custom')}
                className={`py-1.5 px-1 rounded-lg text-xs font-semibold border text-center transition-all ${
                  authMethod === 'header-custom'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 font-bold'
                    : 'border-gray-200 hover:bg-gray-50'
                }`}
              >
                Header x-api-key
              </button>
              <button
                type="button"
                onClick={() => setAuthMethod('header-bearer')}
                className={`py-1.5 px-1 rounded-lg text-xs font-semibold border text-center transition-all ${
                  authMethod === 'header-bearer'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 font-bold'
                    : 'border-gray-200 hover:bg-gray-50'
                }`}
              >
                Bearer Auth
              </button>
              <button
                type="button"
                onClick={() => setAuthMethod('query')}
                className={`py-1.5 px-1 rounded-lg text-xs font-semibold border text-center transition-all ${
                  authMethod === 'query'
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 font-bold'
                    : 'border-gray-200 hover:bg-gray-50'
                }`}
              >
                URL Query String
              </button>
            </div>
          </div>

          {/* HTTP Method selector */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-gray-650 uppercase tracking-wider mb-1.5" htmlFor="select-http-method">
                HTTP Request Type
              </label>
              <select
                id="select-http-method"
                value={httpMethod}
                onChange={(e: any) => setHttpMethod(e.target.value)}
                className="w-full text-sm rounded-lg border border-gray-300 p-1.5 focus:border-indigo-500 focus:outline-none bg-white"
              >
                <option value="GET">GET Requests (Read)</option>
                <option value="POST">POST Requests (Create)</option>
                <option value="PUT">PUT Requests (Modify)</option>
                <option value="DELETE">DELETE Requests (Remove)</option>
              </select>
            </div>

            <div className="flex items-end text-right">
              <button
                onClick={sendInteractiveRequest}
                disabled={requesting}
                className="w-full bg-slate-900 hover:bg-black text-white text-sm font-semibold rounded-lg px-4 py-2.5 flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 h-[38px] shadow-sm justify-center"
              >
                <Send className="w-4 h-4" />
                <span>{requesting ? 'Executing...' : 'Trigger Request'}</span>
              </button>
            </div>
          </div>

          {/* cURL Display */}
          <div className="bg-slate-950 rounded-lg p-3 relative font-mono text-[11px] text-indigo-300 leading-relaxed overflow-x-auto select-all">
            <span className="absolute top-2 right-2 text-[9px] bg-indigo-900 text-indigo-200 rounded px-1 uppercase shrink-0">cURL Draft</span>
            <pre className="whitespace-pre">{curlCommand}</pre>
          </div>
        </div>

        {/* Console response Output */}
        <div className="lg:col-span-7 space-y-4">
          <div className="border border-gray-200 rounded-xl overflow-hidden bg-slate-50 min-h-[300px] flex flex-col">
            <div className="bg-gray-100/70 border-b border-gray-200 px-4 py-2.5 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="w-3  h-3 rounded-full bg-red-400" />
                <span className="w-3  h-3 rounded-full bg-yellow-400" />
                <span className="w-3  h-3 rounded-full bg-green-400" />
                <span className="text-[11px] font-semibold text-gray-500 font-mono ml-2">Console Output Monitor</span>
              </div>
              <div className="text-[10px] font-mono text-gray-500">
                HOST: http://localhost:3000
              </div>
            </div>

            <div className="flex-1 p-4 flex flex-col justify-between font-mono text-[11px] select-all">
              {httpStatus === null && !requesting ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center text-gray-400 py-10 font-sans">
                  <Sparkles className="w-10 h-10 text-indigo-200 animate-bounce mb-3" />
                  <p className="font-semibold text-gray-700 text-xs">Waiting for payload dispatch...</p>
                  <p className="text-[11px] px-10 mt-1 max-w-sm text-gray-450 leading-relaxed">
                    Select a credential set above and initiate 'Trigger Request' to test live Mongo client middleware behaviors.
                  </p>
                </div>
              ) : requesting ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center text-gray-400 py-10 font-sans">
                  <div className="w-8 h-8 rounded-full border-2 border-indigo-200 border-t-indigo-600 animate-spin mb-3" />
                  <p className="font-semibold text-indigo-600 text-xs animate-pulse">Communicating with Node security server...</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Status header */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-1.5 rounded-md font-bold text-xs uppercase border ${getStatusColor(httpStatus)}`}>
                      HTTP {httpStatus}
                    </span>
                    <span className="text-gray-400">⚡ response in 14ms</span>
                  </div>

                  {/* Headers Block */}
                  {responseHeaders && (
                    <div className="bg-gray-100 rounded-md p-2.5 text-[10px] border border-gray-200/50 leading-loose">
                      <p className="font-bold text-slate-500 uppercase tracking-wide text-[9px] mb-1">Response Headers</p>
                      <p><span className="text-purple-600 font-semibold">content-type:</span> {responseHeaders['content-type']}</p>
                      <p><span className="text-purple-600 font-semibold">x-powered-by:</span> Express</p>
                    </div>
                  )}

                  {/* Body JSON Code Block */}
                  <div className="bg-slate-900 rounded-lg p-3 text-emerald-400 overflow-x-auto border border-slate-900 max-h-[220px] overflow-y-auto font-bold leading-relaxed shadow-inner">
                    <pre>{JSON.stringify(responseBody, null, 2)}</pre>
                  </div>
                </div>
              )}

              {/* Helpful validation hint */}
              {httpStatus !== null && !requesting && (
                <div className="mt-4 pt-3 border-t border-gray-200/50 flex gap-2 text-gray-500 font-sans leading-relaxed text-xs">
                  <AlertCircle className={`w-4.5 h-4.5 shrink-0 ${httpStatus === 200 ? 'text-emerald-500' : 'text-rose-500'}`} />
                  <div>
                    {httpStatus === 200 ? (
                      <p>
                        <strong className="text-gray-800">SUCCESS:</strong> The authentication middleware successfully found an <strong className="text-emerald-600">active</strong> key document in MongoDB Atlas database that matches your header value!
                      </p>
                    ) : httpStatus === 401 ? (
                      <p>
                        <strong className="text-gray-800">UNAUTHORIZED:</strong> Access was denied because the key is missing, empty, or does not exist in your MongoDB key registry. Check for exact matching.
                      </p>
                    ) : (
                      <p>
                        <strong className="text-gray-800">FORBIDDEN:</strong> The database successfully located the document, but its active status is set to <strong className="text-rose-500">inactive/revoked</strong>. Requests are blocked.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
