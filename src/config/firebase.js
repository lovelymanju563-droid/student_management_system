import fs from 'node:fs';
import path from 'node:path';
import {
  initializeApp,
  cert,
  applicationDefault,
  getApps,
} from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import env from './env.js';
import { createInMemoryFirestore } from '../repositories/inMemoryDb.js';

let firestoreInstance = null;
let dbMode = 'uninitialized';

function resolveCredential() {
  if (env.firebase.serviceAccountJson) {
    const parsed = JSON.parse(env.firebase.serviceAccountJson);
    return cert(parsed);
  }

  if (env.firebase.projectId && env.firebase.clientEmail && env.firebase.privateKey) {
    return cert({
      projectId: env.firebase.projectId,
      clientEmail: env.firebase.clientEmail,
      privateKey: env.firebase.privateKey,
    });
  }

  if (env.firebase.serviceAccountPath) {
    const resolvedPath = path.resolve(process.cwd(), env.firebase.serviceAccountPath);
    if (fs.existsSync(resolvedPath)) {
      const raw = fs.readFileSync(resolvedPath, 'utf8');
      return cert(JSON.parse(raw));
    }
    throw new Error(
      `Firebase service account file not found at: ${resolvedPath}`
    );
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return applicationDefault();
  }

  return null;
}

export function initFirebase() {
  if (firestoreInstance) {
    return firestoreInstance;
  }

  if (env.useInMemoryDb) {
    firestoreInstance = createInMemoryFirestore();
    dbMode = 'in-memory';
    return firestoreInstance;
  }

  let credential = null;
  let credentialError = null;
  try {
    credential = resolveCredential();
  } catch (err) {
    credentialError = err;
  }

  const hasEmulator = Boolean(env.firebase.emulatorHost);

  if (!hasEmulator && (!credential || credentialError)) {
    if (env.nodeEnv !== 'production') {
      const reason = credentialError
        ? credentialError.message
        : 'No Firebase credentials or emulator configured';
      console.warn(
        `[DB] ${reason}. Falling back to in-memory Firestore store for ${env.nodeEnv} mode.`
      );
      firestoreInstance = createInMemoryFirestore();
      dbMode = 'in-memory';
      return firestoreInstance;
    }

    throw (
      credentialError ||
      new Error(
        'Firebase credentials are required in production. Set FIREBASE_SERVICE_ACCOUNT_JSON, FIREBASE_SERVICE_ACCOUNT_PATH, or FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY.'
      )
    );
  }

  if (getApps().length === 0) {
    const options = {};

    if (env.firebase.projectId) {
      options.projectId = env.firebase.projectId;
    }

    if (!hasEmulator && credential) {
      options.credential = credential;
    }

    initializeApp(options);
  }

  const app = getApps()[0];
  firestoreInstance =
    env.firebase.databaseId && env.firebase.databaseId !== '(default)'
      ? getFirestore(app, env.firebase.databaseId)
      : getFirestore(app);

  firestoreInstance.settings({ ignoreUndefinedProperties: true });
  dbMode = hasEmulator ? 'firestore-emulator' : 'firestore';
  return firestoreInstance;
}

export function setDbInstance(customDb, mode = 'in-memory') {
  firestoreInstance = customDb;
  dbMode = mode;
}

export function getDbMode() {
  return dbMode;
}

export function getDb() {
  if (!firestoreInstance) {
    return initFirebase();
  }
  return firestoreInstance;
}
