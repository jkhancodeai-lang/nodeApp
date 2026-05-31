/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { MongoClient, ObjectId } from 'mongodb';
import { randomBytes } from 'crypto';
import dotenv from 'dotenv';
import { ApiKey, AuthLog } from './src/types.js';

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

let mongoClient: MongoClient | null = null;
let dbConnected = false;
let dbName = '';
let connectionError = '';

// Helper API Key Generator
function generateApiKey(): string {
  return `sk_live_${randomBytes(16).toString('hex')}`;
}

// Key masker for safe logs
function maskApiKey(key: string): string {
  if (key.length <= 12) return '********';
  return `${key.slice(0, 8)}...${key.slice(-4)}`;
}

// Connection to MongoDB
async function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is missing.');
  }
  if (!mongoClient) {
    mongoClient = new MongoClient(uri, {
      connectTimeoutMS: 5000,
      serverSelectionTimeoutMS: 5000,
    });
    try {
      await mongoClient.connect();
      dbConnected = true;
      dbName = mongoClient.db().databaseName || 'api_auth_db';
      console.log(`Connected successfully to MongoDB Atlas database: ${dbName}`);
    } catch (err) {
      mongoClient = null; // Clear cached instance on connection failure so we retry fresh next time
      throw err;
    }
  }
  return mongoClient.db(dbName);
}

// In-memory fallback dataset for seamless preview exploration
let inMemoryKeys: ApiKey[] = [
  {
    _id: '1',
    name: "Production Frontend Client",
    key: "sk_live_demoKey12345ActiveClient",
    status: "active",
    createdAt: new Date(Date.now() - 3600000 * 24 * 5).toISOString(), // 5 days ago
    totalRequests: 24,
    lastUsedAt: new Date(Date.now() - 60000).toISOString() // 1 min ago
  },
  {
    _id: '2',
    name: "Staging Test Client",
    key: "sk_live_demoKey67890Revoked",
    status: "inactive",
    createdAt: new Date(Date.now() - 3600000 * 24 * 2).toISOString(), // 2 days ago
    totalRequests: 2,
    lastUsedAt: new Date(Date.now() - 3600000 * 2).toISOString() // 2 hours ago
  }
];

let inMemoryLogs: AuthLog[] = [
  {
    _id: 'log_1',
    timestamp: new Date(Date.now() - 60000).toISOString(),
    keyMasked: "sk_live_de...eClient",
    keyId: '1',
    keyName: 'Production Frontend Client',
    endpoint: '/api/v1/secure-data',
    method: 'GET',
    status: 'allowed',
    reason: 'Authenticated successfully',
    ip: '192.168.1.1'
  },
  {
    _id: 'log_2',
    timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
    keyMasked: "sk_live_de...voked",
    keyId: '2',
    keyName: 'Staging Test Client',
    endpoint: '/api/v1/secure-data',
    method: 'POST',
    status: 'denied',
    reason: 'API key has been inactive or revoked',
    ip: '192.168.1.1'
  }
];

async function tryConnectDb() {
  if (!process.env.MONGODB_URI) {
    dbConnected = false;
    connectionError = 'MONGODB_URI is not set in environment or Secrets.';
    return;
  }
  try {
    const db = await getDb();
    dbConnected = true;
    connectionError = '';
    
    // Seed MongoDB Atlas with initial indexes / collections if completely empty
    const collections = await db.listCollections().toArray();
    if (!collections.some(c => c.name === 'api_keys')) {
      const keysCollection = db.collection('api_keys');
      await keysCollection.createIndex({ key: 1 }, { unique: true });
      // Insert demo keys
      await keysCollection.insertMany(
        inMemoryKeys.map(k => {
          const { _id, ...rest } = k;
          return rest;
        })
      );
    }
    if (!collections.some(c => c.name === 'auth_logs')) {
      await db.collection('auth_logs').createIndex({ timestamp: -1 });
      await db.collection('auth_logs').insertMany(
        inMemoryLogs.map(l => {
          const { _id, ...rest } = l;
          return rest;
        })
      );
    }
  } catch (err: any) {
    dbConnected = false;
    mongoClient = null; // Decouple immediately to reset state machine

    let rawMsg = err.message || '';
    if (
      rawMsg.includes('SSL routines') || 
      rawMsg.includes('alert internal error') || 
      rawMsg.includes('alert number 80') || 
      rawMsg.includes('tlsv1 alert')
    ) {
      connectionError = 'SSL Alert 80: IP Address Blocked. MongoDB Atlas has rejected our dynamic client connection. SOLUTION: Go to your MongoDB Atlas dashboard -> Network Access -> Add IP Address, and add 0.0.0.0/0 (allow all temporary connection sources) to access your database from this cloud preview.';
    } else if (rawMsg.includes('Topology is closed')) {
      connectionError = 'MongoDB connection pool closed. Please click the retry icon on the status panel to trigger a clean reconnect.';
    } else {
      connectionError = rawMsg || 'Could not connect to MongoDB Atlas cluster.';
    }
    console.warn('MongoDB Connection Failed:', connectionError);
  }
}

// Trigger connection logic asynchronously on boot
tryConnectDb();

// Audit log helper function
async function logRequest(
  keyId: string | undefined, 
  keyName: string | undefined, 
  keyMasked: string, 
  endpoint: string, 
  method: string, 
  status: 'allowed' | 'denied', 
  reason: string, 
  ip: string
) {
  const newLog: AuthLog = {
    timestamp: new Date().toISOString(),
    keyMasked,
    keyId,
    keyName,
    endpoint,
    method,
    status,
    reason,
    ip
  };

  if (dbConnected) {
    try {
      const db = await getDb();
      const { _id, ...docWithoutId } = newLog;
      await db.collection('auth_logs').insertOne(docWithoutId as any);
      
      if (keyId && status === 'allowed') {
        const idQuery = ObjectId.isValid(keyId) ? { _id: new ObjectId(keyId) } : undefined;
        if (idQuery) {
          await db.collection('api_keys').updateOne(
            idQuery,
            { 
              $inc: { totalRequests: 1 },
              $set: { lastUsedAt: new Date().toISOString() }
            }
          );
        }
      }
      return;
    } catch (err) {
      console.error('Failed to log request to MongoDB Atlas:', err);
    }
  }

  // Local/In-memory logging
  newLog._id = 'local_' + Math.random().toString(36).substring(2, 9);
  inMemoryLogs.push(newLog);
  if (keyId && status === 'allowed') {
    const k = inMemoryKeys.find(item => item._id === keyId);
    if (k) {
      k.totalRequests += 1;
      k.lastUsedAt = new Date().toISOString();
    }
  }
}

// ---------------- API ENDPOINTS -------------------

// Database Status Endpoint
app.get('/api/db-status', async (req: Request, res: Response) => {
  // Try reconnecting if not connected and client requests it
  if (!dbConnected && process.env.MONGODB_URI) {
    await tryConnectDb();
  }
  res.json({
    connected: dbConnected,
    databaseName: dbConnected ? dbName : null,
    error: connectionError || null,
    usingFallback: !dbConnected
  });
});

// Force Database Reconnect
app.post('/api/db-reconnect', async (req: Request, res: Response) => {
  // Clear cached client to trigger fresh connection process
  mongoClient = null;
  dbConnected = false;
  connectionError = '';
  await tryConnectDb();
  res.json({
    connected: dbConnected,
    databaseName: dbConnected ? dbName : null,
    error: connectionError || null,
    usingFallback: !dbConnected
  });
});

// List API Keys
app.get('/api/api-keys', async (req: Request, res: Response) => {
  if (dbConnected) {
    try {
      const db = await getDb();
      const keys = await db.collection('api_keys').find({}).toArray();
      const formatted = keys.map(k => ({
        ...k,
        _id: k._id.toString()
      }));
      return res.json({ success: true, keys: formatted });
    } catch (err: any) {
      console.error('Mongo list api-keys error:', err);
    }
  }
  return res.json({ success: true, keys: inMemoryKeys, usingFallback: true });
});

// Create API Key
app.post('/api/api-keys', async (req: Request, res: Response) => {
  const { name } = req.body;
  if (!name || name.trim() === '') {
    return res.status(400).json({ success: false, error: 'Name field is required' });
  }

  const generated = generateApiKey();
  const newKey: ApiKey = {
    name: name.trim(),
    key: generated,
    status: 'active',
    createdAt: new Date().toISOString(),
    totalRequests: 0
  };

  if (dbConnected) {
    try {
      const db = await getDb();
      const { _id, ...docWithoutId } = newKey;
      const result = await db.collection('api_keys').insertOne(docWithoutId as any);
      const inserted = {
        ...newKey,
        _id: result.insertedId.toString()
      };
      return res.json({ success: true, key: inserted });
    } catch (err: any) {
      console.error('Mongo create api-key error:', err);
    }
  }

  newKey._id = 'local_' + Math.random().toString(36).substring(2, 9);
  inMemoryKeys.push(newKey);
  return res.json({ success: true, key: newKey, usingFallback: true });
});

// Toggle/Update API Key Status
app.patch('/api/api-keys/:id/status', async (req: Request, res: Response) => {
  const { id } = req.params;
  const { status } = req.body;

  if (status !== 'active' && status !== 'inactive') {
    return res.status(400).json({ success: false, error: 'Invalid status. Must be active or inactive' });
  }

  if (dbConnected && ObjectId.isValid(id)) {
    try {
      const db = await getDb();
      const result = await db.collection('api_keys').updateOne(
        { _id: new ObjectId(id) },
        { $set: { status } }
      );
      if (result.matchedCount > 0) {
        return res.json({ success: true });
      }
    } catch (err) {
      console.error('Mongo update key status error:', err);
    }
  }

  const localKey = inMemoryKeys.find(k => k._id === id);
  if (localKey) {
    localKey.status = status;
    return res.json({ success: true, usingFallback: true });
  }

  return res.status(404).json({ success: false, error: 'API key not found' });
});

// Delete API Key
app.delete('/api/api-keys/:id', async (req: Request, res: Response) => {
  const { id } = req.params;

  if (dbConnected && ObjectId.isValid(id)) {
    try {
      const db = await getDb();
      const result = await db.collection('api_keys').deleteOne({ _id: new ObjectId(id) });
      if (result.deletedCount > 0) {
        return res.json({ success: true });
      }
    } catch (err) {
      console.error('Mongo delete key error:', err);
    }
  }

  const index = inMemoryKeys.findIndex(k => k._id === id);
  if (index !== -1) {
    inMemoryKeys.splice(index, 1);
    return res.json({ success: true, usingFallback: true });
  }

  return res.status(404).json({ success: false, error: 'API key not found' });
});

// List Authentication Audit Logs
app.get('/api/auth-logs', async (req: Request, res: Response) => {
  if (dbConnected) {
    try {
      const db = await getDb();
      const logs = await db.collection('auth_logs')
        .find({})
        .sort({ timestamp: -1 })
        .limit(100)
        .toArray();
      const formatted = logs.map(l => ({
        ...l,
        _id: l._id.toString()
      }));
      return res.json({ success: true, logs: formatted });
    } catch (err) {
      console.error('Mongo fetch auth logs error:', err);
    }
  }
  // Return reversed array so latest log is first
  return res.json({ success: true, logs: [...inMemoryLogs].reverse() });
});

// Clear Authentication Logs
app.post('/api/auth-logs/clear', async (req: Request, res: Response) => {
  if (dbConnected) {
    try {
      const db = await getDb();
      await db.collection('auth_logs').deleteMany({});
      return res.json({ success: true });
    } catch (err) {
      console.error('Mongo clear logs error:', err);
    }
  }
  inMemoryLogs = [];
  return res.json({ success: true, usingFallback: true });
});

// ----- SECURED POST API: FETCH FIRST GEMINI RECORD -----
// Returns the apiKey from the first record in the gemini collection
app.post('/api/v1/gemini/first-key', async (req: Request, res: Response) => {
  // Extract API key from headers, Bearer token, or query string
  let apiKey = req.headers['x-api-key'] as string;
  
  if (!apiKey) {
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      apiKey = authHeader.substring(7);
    }
  }

  if (!apiKey) {
    apiKey = req.query.apiKey as string;
  }

  const endpoint = '/api/v1/gemini/first-key';
  const method = 'POST';
  const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
  const ip = Array.isArray(rawIp) ? rawIp[0] : (rawIp as string).split(',')[0].trim();

  // Validate API key is provided
  if (!apiKey || apiKey.trim() === '') {
    const failReason = 'API authentication credentials missing';
    await logRequest(undefined, undefined, 'None Provided', endpoint, method, 'denied', failReason, ip);
    return res.status(401).json({
      authenticated: false,
      status: 401,
      error: 'Unauthorized',
      message: 'Access Denied: API key missing. Integrate x-api-key header or Authorization: Bearer <key> to authenticate.',
      timestamp: new Date().toISOString()
    });
  }

  // Find valid API keys
  let matchedKey: ApiKey | null = null;
  if (dbConnected) {
    try {
      const db = await getDb();
      const result = await db.collection('api_keys').findOne({ key: apiKey });
      if (result) {
        matchedKey = {
          ...result,
          _id: result._id.toString()
        } as ApiKey;
      }
    } catch (err) {
      console.error('Auth check DB query error:', err);
    }
  }

  // Fallback to local keys searching if MongoDB query was skipped or failed
  if (!matchedKey) {
    matchedKey = inMemoryKeys.find(k => k.key === apiKey) || null;
  }

  const masked = maskApiKey(apiKey);

  if (!matchedKey) {
    const failReason = 'Invalid authenticate key credentials';
    await logRequest(undefined, undefined, masked, endpoint, method, 'denied', failReason, ip);
    return res.status(401).json({
      authenticated: false,
      status: 401,
      error: 'Unauthorized',
      message: 'Access Denied: The provided API key is invalid or unrecognized.',
      timestamp: new Date().toISOString()
    });
  }

  if (matchedKey.status !== 'active') {
    const failReason = 'API key status set to inactive or revoked';
    await logRequest(matchedKey._id, matchedKey.name, masked, endpoint, method, 'denied', failReason, ip);
    return res.status(403).json({
      authenticated: false,
      status: 403,
      error: 'Forbidden',
      message: `Access Denied: This key ('${matchedKey.name}') was deactivated or revoked.`,
      timestamp: new Date().toISOString()
    });
  }

  // API Key Verified! Fetch first record from gemini collection
  let geminiData = null;
  let error = null;

  if (dbConnected) {
    try {
      const db = await getDb();
      const record = await db.collection('gemini').findOne({});
      
      if (record) {
        geminiData = {
          apiKey: record.apiKey || null,
          _id: record._id?.toString() || null
        };
      } else {
        error = 'No records found in gemini collection';
      }
    } catch (err: any) {
      console.error('Gemini collection query error:', err);
      error = err.message || 'Failed to query gemini collection';
    }
  } else {
    error = 'Database not connected';
  }

  // Log the successful authentication
  await logRequest(matchedKey._id, matchedKey.name, masked, endpoint, method, 'allowed', 'Authenticated and fetched gemini data', ip);

  if (error) {
    return res.status(500).json({
      authenticated: true,
      status: 500,
      error: 'Internal Server Error',
      message: error,
      timestamp: new Date().toISOString()
    });
  }

  if (!geminiData) {
    return res.status(404).json({
      authenticated: true,
      status: 404,
      error: 'Not Found',
      message: 'No records found in gemini collection',
      timestamp: new Date().toISOString()
    });
  }

  // Success: Return the apiKey from first record
  res.json({
    authenticated: true,
    status: 200,
    success: true,
    message: 'Successfully fetched first record from gemini collection',
    data: geminiData,
    client: matchedKey.name,
    timestamp: new Date().toISOString()
  });
});

// ----- THE MAIN PROTECTED SECURE ENDPOINT -----
// Incoming Requests are authenticated here via custom API key validations stored in MongoDB Atlas
app.all('/api/v1/secure-data', async (req: Request, res: Response) => {
  // Extract key through standard practices:
  // 1. x-api-key custom headers
  // 2. Authorization Bearer standards
  // 3. Query string api_key fallbacks
  let apiKey = req.headers['x-api-key'] as string;
  
  if (!apiKey) {
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
      apiKey = authHeader.substring(7);
    }
  }

  if (!apiKey) {
    apiKey = req.query.apiKey as string;
  }

  const endpoint = req.originalUrl || req.url || '/api/v1/secure-data';
  const method = req.method;
  const rawIp = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
  const ip = Array.isArray(rawIp) ? rawIp[0] : (rawIp as string).split(',')[0].trim();

  if (!apiKey || apiKey.trim() === '') {
    const failReason = 'API authentication credentials missing';
    await logRequest(undefined, undefined, 'None Provided', endpoint, method, 'denied', failReason, ip);
    return res.status(401).json({
      authenticated: false,
      status: 401,
      error: 'Unauthorized',
      message: 'Access Denied: API key missing. Integrate x-api-key header or Authorization: Bearer <key> to authenticate.',
      timestamp: new Date().toISOString()
    });
  }

  // Find valid API keys
  let matchedKey: ApiKey | null = null;
  if (dbConnected) {
    try {
      const db = await getDb();
      const result = await db.collection('api_keys').findOne({ key: apiKey });
      if (result) {
        matchedKey = {
          ...result,
          _id: result._id.toString()
        } as ApiKey;
      }
    } catch (err) {
      console.error('Auth check DB query error:', err);
    }
  }

  // Fallback to local keys searching if MongoDB query was skipped or failed
  if (!matchedKey) {
    matchedKey = inMemoryKeys.find(k => k.key === apiKey) || null;
  }

  const masked = maskApiKey(apiKey);

  if (!matchedKey) {
    const failReason = 'Invalid authenticate key credentials';
    await logRequest(undefined, undefined, masked, endpoint, method, 'denied', failReason, ip);
    return res.status(401).json({
      authenticated: false,
      status: 401,
      error: 'Unauthorized',
      message: 'Access Denied: The provided API key is invalid or unrecognized by MongoDB Atlas.',
      timestamp: new Date().toISOString()
    });
  }

  if (matchedKey.status !== 'active') {
    const failReason = 'API key status set to inactive or revoked';
    await logRequest(matchedKey._id, matchedKey.name, masked, endpoint, method, 'denied', failReason, ip);
    return res.status(403).json({
      authenticated: false,
      status: 403,
      error: 'Forbidden',
      message: `Access Denied: This key ('${matchedKey.name}') was deactivated or revoked.`,
      timestamp: new Date().toISOString()
    });
  }

  // API Key Verified! Proceed to successful action response
  await logRequest(matchedKey._id, matchedKey.name, masked, endpoint, method, 'allowed', 'Authenticated successfully', ip);

  res.json({
    authenticated: true,
    status: 200,
    message: 'Authorized successfully! Connection secured via MongoDB Atlas client authentication.',
    client: matchedKey.name,
    keyMasked: masked,
    timestamp: new Date().toISOString(),
    payload: {
      location: 'MongoDB Atlas Cloud Secure Shield',
      secureHash: randomBytes(8).toString('hex'),
      databaseMode: dbConnected ? 'MongoDB Atlas (Live Cluster)' : 'Active In-Memory Sandbox Fallback',
      confidentialReport: {
        serverUptime: `${Math.round(process.uptime())}s`,
        currentLoad: process.cpuUsage(),
        environment: process.env.NODE_ENV || 'development'
      }
    }
  });
});

// ---------------- VITE MIDDLEWARE SETUP -------------------

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.all('*', (req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Express server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
