import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  setDoc,
  onSnapshot,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { UserBackupData } from '../types/torn';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function signInWithGoogle(): Promise<User | null> {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    console.error('Google Sign-In Error:', err);
    throw err;
  }
}

export async function logOutUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch (err) {
    console.error('Sign Out Error:', err);
  }
}

export async function testFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    // Missing doc / permission denied still proves server reachability
    return true;
  }
}

// Cap outgoing payload sizes to stay well under Firestore's 1MB document limit
function sanitizeBackupPayload(data: UserBackupData): Record<string, unknown> {
  return {
    version: typeof data.version === 'number' ? data.version : 1,
    timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
    apiKey: typeof data.apiKey === 'string' ? data.apiKey.slice(0, 64) : '',
    bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks.slice(0, 300) : [],
    tags: data.tags && typeof data.tags === 'object' ? data.tags : {},
    notes: data.notes && typeof data.notes === 'object' ? data.notes : {},
    attackHistory: Array.isArray(data.attackHistory) ? data.attackHistory.slice(0, 200) : [],
    abroadAlertRules: Array.isArray(data.abroadAlertRules)
      ? data.abroadAlertRules.slice(0, 50)
      : [],
    watchedFactions: Array.isArray(data.watchedFactions)
      ? data.watchedFactions.slice(0, 40)
      : [],
    flightLogs: Array.isArray(data.flightLogs) ? data.flightLogs.slice(0, 200) : [],
    favoriteRoutes: Array.isArray(data.favoriteRoutes)
      ? data.favoriteRoutes.slice(0, 50)
      : [],
    hospWatchIds: Array.isArray(data.hospWatchIds) ? data.hospWatchIds.slice(0, 200) : [],
    warMode: Boolean(data.warMode),
    updatedAt: serverTimestamp(),
  };
}

export async function saveCloudBackup(
  uid: string,
  data: UserBackupData
): Promise<boolean> {
  if (!uid) return false;
  const path = `users/${uid}/backups/latest`;
  try {
    const docRef = doc(db, 'users', uid, 'backups', 'latest');
    await setDoc(docRef, sanitizeBackupPayload(data), { merge: true });
    return true;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, path);
    } catch {
      return false;
    }
  }
}

export async function loadCloudBackup(uid: string): Promise<UserBackupData | null> {
  if (!uid) return null;
  const path = `users/${uid}/backups/latest`;
  try {
    const docRef = doc(db, 'users', uid, 'backups', 'latest');
    const snap = await getDocFromServer(docRef);
    if (snap.exists()) {
      return snap.data() as UserBackupData;
    }
    return null;
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.GET, path);
    } catch {
      return null;
    }
  }
}

export function subscribeToCloudBackup(
  uid: string,
  onData: (backup: UserBackupData | null, meta: { fromCache: boolean; hasPendingWrites: boolean }) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/backups/latest`;
  const docRef = doc(db, 'users', uid, 'backups', 'latest');
  return onSnapshot(
    docRef,
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserBackupData) : null, {
        fromCache: snap.metadata.fromCache,
        hasPendingWrites: snap.metadata.hasPendingWrites,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}
