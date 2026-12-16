import { initializeApp } from "firebase/app";
import { getAuth, signInAnonymously, onAuthStateChanged } from "firebase/auth";
import { getDatabase, ref, set, update, onValue, onDisconnect, serverTimestamp, remove } from "firebase/database";
import { firebaseConfig } from "./firebase-config.js";

let app, auth, db;
export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.databaseURL);
}
export async function initializeFirebase() {
  if (!isFirebaseConfigured()) throw new Error("Falta configurar Firebase. Sigue FIREBASE_SETUP.md.");
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getDatabase(app);
  const credential = await signInAnonymously(auth);
  return { uid: credential.user.uid, db, auth };
}
export function dbRef(path) { return ref(db, path); }
export { ref, set, update, onValue, onDisconnect, serverTimestamp, remove };
export function watchAuth(callback) { return onAuthStateChanged(auth, callback); }
