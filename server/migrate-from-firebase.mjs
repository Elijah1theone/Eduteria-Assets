import { createRequire } from 'module';
import { MongoClient } from 'mongodb';

const require = createRequire(new URL('../package.json', import.meta.url));
const { initializeApp } = require('firebase/app');
const { getAuth, signInWithEmailAndPassword, signOut } = require('firebase/auth');
const { getFirestore, collection, getDocs } = require('firebase/firestore');

const firebaseConfig = {
  projectId: "asset-manager-b3d26",
  appId: "1:589294199747:web:8838b3f2a5e3d4c6ec9376",
  storageBucket: "asset-manager-b3d26.firebasestorage.app",
  apiKey: "AIzaSyCRUnIlRLW6idcB-vlMeBgigHdPrw8vpW0",
  authDomain: "asset-manager-b3d26.firebaseapp.com",
  messagingSenderId: "589294199747",
  measurementId: "G-VGL456WEZG",
};

const MONGO_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018';
const DB_NAME = process.env.MONGO_DB || 'eduteria_assets';
const COLLECTIONS = [
  'employees',
  'assets',
  'fireExtinguishers',
  'departments',
  'user_roles',
  'activity_log',
];

function serializeFirestoreValue(val) {
  if (val && typeof val === 'object') {
    if (typeof val.toDate === 'function') {
      return val.toDate().toISOString();
    }
    if (Array.isArray(val)) {
      return val.map(serializeFirestoreValue);
    }
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) {
        out[k] = serializeFirestoreValue(v);
      }
    }
    return out;
  }
  return val;
}

async function migrate() {
  const fbApp = initializeApp(firebaseConfig);
  const auth = getAuth(fbApp);
  const fsDb = getFirestore(fbApp);

  const email = process.env.FB_ADMIN_EMAIL || 'admin@eduteria.local';
  const password = process.env.FB_ADMIN_PASSWORD || 'Eduteria@12#';
  await signInWithEmailAndPassword(auth, email, password);

  const mongoClient = new MongoClient(MONGO_URI);
  await mongoClient.connect();
  const mongoDb = mongoClient.db(DB_NAME);

  const summary = {};
  for (const colName of COLLECTIONS) {
    const snap = await getDocs(collection(fsDb, colName));
    const col = mongoDb.collection(colName);
    let count = 0;

    for (const d of snap.docs) {
      const id = String(d.id);
      const data = serializeFirestoreValue(d.data());
      await col.replaceOne(
        { _id: id },
        { ...data, id: data.id ?? id, _id: id },
        { upsert: true }
      );
      count++;
    }
    summary[colName] = count;
    console.log(`Migrated ${colName}: ${count} documents`);
  }

  await signOut(auth);
  await mongoClient.close();
  console.log('Migration complete:', JSON.stringify(summary));
  process.exit(0);
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
