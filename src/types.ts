/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ApiKey {
  _id?: string;
  name: string;
  key: string; // The clear text key initially, or we can hash it for security.
  status: 'active' | 'inactive';
  createdAt: string;
  lastUsedAt?: string;
  totalRequests: number;
}

export interface AuthLog {
  _id?: string;
  timestamp: string;
  keyMasked: string;
  keyId?: string;
  keyName?: string;
  endpoint: string;
  method: string;
  status: 'allowed' | 'denied';
  reason?: string;
  ip: string;
}

export interface ConnectionStatus {
  connected: boolean;
  databaseName?: string;
  error?: string;
  usingFallback?: boolean;
}
