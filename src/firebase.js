import { initializeApp, getApps } from "firebase/app";
import { getAuth, signInAnonymously, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { getDatabase, ref, set, update, onValue, onDisconnect, serverTimestamp, remove, get } from "firebase/database";
import { firebaseConfig } from "./firebase-config.js";

let app, auth, db;
function ensureFirebase() {
  if (!isFirebaseConfigured()) throw new Error("Falta configurar Firebase. Revisa src/firebase-config.js.");
  if (!app) app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  if (!auth) auth = getAuth(app);
  if (!db) db = getDatabase(app);
  return { app, auth, db };
}
export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.databaseURL);
}
export async function initializeFirebase() {
  const { auth, db } = ensureFirebase();
  if (auth.currentUser && !auth.currentUser.isAnonymous) await signOut(auth);
  const user = auth.currentUser?.isAnonymous ? auth.currentUser : (await signInAnonymously(auth)).user;
  return { uid: user.uid, db, auth };
}
export async function signInAdmin(email, password) {
  const { auth, db } = ensureFirebase();
  const credential = await signInWithEmailAndPassword(auth, email, password);
  return { uid: credential.user.uid, email: credential.user.email, db, auth };
}
export async function signOutCurrentUser() { const { auth } = ensureFirebase(); await signOut(auth); }
export function dbRef(path) { ensureFirebase(); return ref(db, path); }
export { ref, set, update, onValue, onDisconnect, serverTimestamp, remove, get };
