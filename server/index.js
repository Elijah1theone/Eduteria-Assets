import express from 'express';
import cors from 'cors';
import { MongoClient } from 'mongodb';
import { EventEmitter } from 'events';

const PORT = process.env.PORT || 4000;
const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018';
const DB_NAME = process.env.MONGO_DB || 'eduteria_assets';

const ALLOWED_COLLECTIONS = new Set([
  'employees',
  'assets',
  'fireExtinguishers',
  'departments',
  'user_roles',
  'activity_log',
  'sessions',
]);

const app = express();
app.use(cors());
app.use(express.json({ limit: '10mb' }));

const emitter = new EventEmitter();
emitter.setMaxListeners(100);

let db;

function validateCollection(req, res, next) {
  const col = req.params.collection;
  if (!ALLOWED_COLLECTIONS.has(col)) {
    return res.status(400).json({ error: `Unknown collection: ${col}` });
  }
  next();
}

function resolvePayload(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const setFields = {};
  const addToSetFields = {};
  const pullFields = {};

  for (const [key, val] of Object.entries(obj)) {
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      if (val.__op === 'serverTimestamp') {
        setFields[key] = new Date().toISOString();
        continue;
      }
      if (val.__op === 'arrayUnion') {
        addToSetFields[key] = { $each: val.items || [] };
        continue;
      }
      if (val.__op === 'arrayRemove') {
        pullFields[key] = { $in: val.items || [] };
        continue;
      }
    }
    if (val !== undefined) {
      setFields[key] = val;
    }
  }

  return { setFields, addToSetFields, pullFields };
}

function notifyChange(collectionName) {
  emitter.emit('change', { collection: collectionName, ts: Date.now() });
}

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    await db.command({ ping: 1 });
    res.json({ ok: true, db: DB_NAME });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Real-time Server-Sent Events stream for live UI updates
app.get('/api/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const onChange = (payload) => {
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  emitter.on('change', onChange);
  const keepAlive = setInterval(() => res.write(': ping\n\n'), 25000);

  req.on('close', () => {
    clearInterval(keepAlive);
    emitter.off('change', onChange);
  });
});

// List documents in a collection (supports optional orderBy & limit)
app.get('/api/collections/:collection', validateCollection, async (req, res) => {
  try {
    const col = db.collection(req.params.collection);
    const { orderByField, orderDir, limitCount } = req.query;
    let cursor = col.find({});
    if (orderByField) {
      cursor = cursor.sort({ [String(orderByField)]: orderDir === 'desc' ? -1 : 1 });
    }
    if (limitCount) {
      cursor = cursor.limit(Number(limitCount));
    }
    const docs = await cursor.toArray();
    res.json(docs.map(({ _id, ...rest }) => ({ id: String(_id), ...rest })));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single document
app.get('/api/collections/:collection/:id', validateCollection, async (req, res) => {
  try {
    const doc = await db.collection(req.params.collection).findOne({ _id: String(req.params.id) });
    if (!doc) return res.status(404).json({ exists: false });
    const { _id, ...rest } = doc;
    res.json({ exists: true, id: String(_id), data: { id: String(_id), ...rest } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create document with auto-generated ID (addDoc)
app.post('/api/collections/:collection', validateCollection, async (req, res) => {
  try {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const { setFields } = resolvePayload(req.body);
    await db.collection(req.params.collection).insertOne({ _id: id, ...setFields, id });
    notifyChange(req.params.collection);
    res.json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Upsert document by ID (setDoc)
app.put('/api/collections/:collection/:id', validateCollection, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { setFields } = resolvePayload(req.body);
    await db.collection(req.params.collection).replaceOne(
      { _id: id },
      { ...setFields, id, _id: id },
      { upsert: true }
    );
    notifyChange(req.params.collection);
    res.json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Partial update (updateDoc, supports arrayUnion / arrayRemove / serverTimestamp)
app.patch('/api/collections/:collection/:id', validateCollection, async (req, res) => {
  try {
    const id = String(req.params.id);
    const { setFields, addToSetFields, pullFields } = resolvePayload(req.body);
    const updateOps = {};
    if (Object.keys(setFields).length > 0) updateOps.$set = setFields;
    if (Object.keys(addToSetFields).length > 0) updateOps.$addToSet = addToSetFields;
    if (Object.keys(pullFields).length > 0) updateOps.$pull = pullFields;

    if (Object.keys(updateOps).length > 0) {
      await db.collection(req.params.collection).updateOne({ _id: id }, updateOps);
      notifyChange(req.params.collection);
    }
    res.json({ id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete document (deleteDoc)
app.delete('/api/collections/:collection/:id', validateCollection, async (req, res) => {
  try {
    const id = String(req.params.id);
    await db.collection(req.params.collection).deleteOne({ _id: id });
    notifyChange(req.params.collection);
    res.json({ deleted: id });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

async function start() {
  const client = new MongoClient(MONGO_URI);
  await client.connect();
  db = client.db(DB_NAME);
  console.log(`Connected to MongoDB at ${MONGO_URI}/${DB_NAME}`);
  app.listen(PORT, '127.0.0.1', () => {
    console.log(`Eduteria Assets API listening on http://127.0.0.1:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
