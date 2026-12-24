import { initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { getAuth, setPersistence, browserSessionPersistence } from 'firebase/auth';
import { getStorage } from 'firebase/storage';

export const firebaseConfig = {
  projectId: "asset-manager-b3d26",
  appId: "1:589294199747:web:8838b3f2a5e3d4c6ec9376",
  storageBucket: "asset-manager-b3d26.firebasestorage.app",
  apiKey: "AIzaSyCRUnIlRLW6idcB-vlMeBgigHdPrw8vpW0",
  authDomain: "asset-manager-b3d26.firebaseapp.com",
  messagingSenderId: "589294199747",
  measurementId: "G-VGL456WEZG",
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);

// Use SESSION persistence: tokens are stored in sessionStorage only.
// Closing the tab/browser or opening a new tab requires a fresh login.
setPersistence(auth, browserSessionPersistence).catch(console.error);
