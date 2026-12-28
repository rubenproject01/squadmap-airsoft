import { initializeApp, getApps } from "firebase/app";

import {
  getAuth,
  signInAnonymously,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updatePassword,
  sendPasswordResetEmail,
  createUserWithEmailAndPassword
} from "firebase/auth";

import {
  getDatabase,
  ref,
  set,
  update,
  onValue,
  onDisconnect,
  serverTimestamp,
  remove,
  get,
  runTransaction,
  increment
} from "firebase/database";

import { firebaseConfig } from "./firebase-config.js";

let app, auth, db;

function ensureFirebase() {
  if (!isFirebaseConfigured()) {
    throw new Error("Falta configurar Firebase. Revisa src/firebase-config.js.");
  }

  if (!app) {
    app = getApps().length
      ? getApps()[0]
      : initializeApp(firebaseConfig);
  }

  if (!auth) auth = getAuth(app);
  if (!db) db = getDatabase(app);

  return { app, auth, db };
}

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.databaseURL
  );
}

function waitForAuth(auth) {
  return new Promise((resolve, reject) => {
    const unsubscribe = onAuthStateChanged(
      auth,
      user => {
        unsubscribe();
        resolve(user);
      },
      reject
    );
  });
}

// Inicializar Firebase sin cambiar la sesión existente
export async function initializeFirebase() {
  const { auth, db } = ensureFirebase();

  const user = await waitForAuth(auth);

  return {
    uid: user?.uid || null,
    user,
    db,
    auth
  };
}

// Sesión anónima exclusiva para solicitar registro
export async function initializeRegistration() {
  const { auth, db } = ensureFirebase();

  let user = await waitForAuth(auth);

  if (!user) {
    user = (await signInAnonymously(auth)).user;
  }

  return {
    uid: user.uid,
    user,
    db,
    auth
  };
}
// Crear cuenta de jugador con correo y contraseña
export async function createPlayerAccount(email, password) {
  const { auth, db } = ensureFirebase();

  const credential = await createUserWithEmailAndPassword(
    auth,
    email,
    password
  );

  return {
    uid: credential.user.uid,
    email: credential.user.email,
    user: credential.user,
    db,
    auth
  };
}

// Inicio de sesión de jugadores
export async function signInPlayer(email, password) {
  const { auth, db } = ensureFirebase();

  const credential = await signInWithEmailAndPassword(
    auth,
    email,
    password
  );

  return {
    uid: credential.user.uid,
    email: credential.user.email,
    user: credential.user,
    db,
    auth
  };
}

// Inicio de sesión del administrador
export async function signInAdmin(email, password) {
  const { auth, db } = ensureFirebase();

  const credential = await signInWithEmailAndPassword(
    auth,
    email,
    password
  );

  return {
    uid: credential.user.uid,
    email: credential.user.email,
    user: credential.user,
    db,
    auth
  };
}

// Cambiar contraseña del usuario autenticado
export async function changePassword(newPassword) {
  const { auth } = ensureFirebase();

  const user = await waitForAuth(auth);

  if (!user || user.isAnonymous) {
    throw new Error("Debes iniciar sesión para cambiar la contraseña.");
  }

  await updatePassword(user, newPassword);
}

// Recuperación de contraseña por correo
export async function resetPassword(email) {
  const { auth } = ensureFirebase();

  await sendPasswordResetEmail(auth, email);
}

// Cerrar sesión
export async function signOutCurrentUser() {
  const { auth } = ensureFirebase();

  await signOut(auth);
}

// Referencias a Realtime Database
export function dbRef(path) {
  ensureFirebase();
  return ref(db, path);
}

export {
  ref,
  set,
  update,
  onValue,
  onDisconnect,
  serverTimestamp,
  remove,
  get,
  runTransaction,
  increment
};
