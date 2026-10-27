import { readFileSync } from 'fs';
import { initializeApp } from 'firebase/app';
import { getFirestore, collection, doc, setDoc } from 'firebase/firestore';

const firebaseConfig = {
  projectId: "asset-manager-b3d26",
  appId: "1:589294199747:web:8838b3f2a5e3d4c6ec9376",
  storageBucket: "asset-manager-b3d26.firebasestorage.app",
  apiKey: "AIzaSyCRUnIlRLW6idcB-vlMeBgigHdPrw8vpW0",
  authDomain: "asset-manager-b3d26.firebaseapp.com",
  messagingSenderId: "589294199747",
  measurementId: "G-VGL456WEZG",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

async function migrateData() {
  const dataRaw = readFileSync('./server/db.json', 'utf8');
  const data = JSON.parse(dataRaw);
  
  console.log('Migrating employees...');
  for (const emp of data.employees || []) {
    await setDoc(doc(db, 'employees', String(emp.id)), emp);
  }

  console.log('Migrating assets...');
  for (const asset of data.assets || []) {
    await setDoc(doc(db, 'assets', String(asset.id)), asset);
  }

  console.log('Migrating fireExtinguishers...');
  for (const fe of data.fireExtinguishers || []) {
    await setDoc(doc(db, 'fireExtinguishers', String(fe.id)), fe);
  }

  console.log('Migration complete!');
  process.exit(0);
}

migrateData().catch(console.error);
