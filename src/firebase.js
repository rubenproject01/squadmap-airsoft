import { initializeApp, getApps } from "firebase/app";
import { getAuth, signInAnonymously, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { getDatabase, ref, set, update, onValue, onDisconnect, serverTimestamp, remove } from "firebase/database";
import { firebaseConfig } from "./firebase-config.js";

let app, auth, db;
function ensureFirebase() {
  if (!isFirebaseConfigured()) throw new Error("Falta configurar Firebase. Sigue FIREBASE_SETUP.md.");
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
  const credential = auth.currentUser?.isAnonymous
    ? { user: auth.currentUser }
    : await signInAnonymously(auth);
  return { uid: credential.user.uid, db, auth };
}
export async function signInAdmin(email, password) {
  const { auth, db } = ensureFirebase();
  const credential = await signInWithEmailAndPassword(auth, email, password);
  return { uid: credential.user.uid, email: credential.user.email, db, auth };
}
export async function signOutCurrentUser() {
  const { auth } = ensureFirebase();
  await signOut(auth);
}
export function dbRef(path) { ensureFirebase(); return ref(db, path); }
export { ref, set, update, onValue, onDisconnect, serverTimestamp, remove };
