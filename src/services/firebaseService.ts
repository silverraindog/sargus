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
  getDoc,
  getDocFromServer,
  setDoc,
  deleteDoc,
  collection,
  query,
  where,
  limit,
  onSnapshot,
  serverTimestamp,
  Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { UserBackupData, WarClaim, WarRoom } from '../types/torn';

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
    return true;
  }
}

function sanitizeBackupPayload(data: UserBackupData): Record<string, unknown> {
  return {
    version: typeof data.version === 'number' ? data.version : 2,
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
    spyReports: data.spyReports && typeof data.spyReports === 'object' ? data.spyReports : {},
    filterPresets: Array.isArray(data.filterPresets) ? data.filterPresets.slice(0, 25) : [],
    joinedWarRoomCode:
      typeof data.joinedWarRoomCode === 'string' ? data.joinedWarRoomCode.slice(0, 32) : '',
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

// ==========================================
// Collaborative Faction War Rooms & Claims
// ==========================================

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 24);
}

export function generateWarRoomCode(factionId?: number): string {
  const prefix = factionId ? `F${factionId}` : 'WAR';
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${rand}`.slice(0, 24);
}

export async function createOrUpdateWarRoom(
  roomCodeRaw: string,
  factionId: number,
  factionName: string
): Promise<WarRoom> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google first to create or join a shared War Room.');

  const roomCode = normalizeRoomCode(roomCodeRaw);
  if (roomCode.length < 4) throw new Error('Room code must be at least 4 characters.');

  const path = `war_rooms/${roomCode}`;
  const roomRef = doc(db, 'war_rooms', roomCode);
  const displayName = (user.displayName || user.email || 'Operator').slice(0, 80);
  const cleanFactionName = (factionName || `Faction #${factionId}`).slice(0, 120);

  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      const payload = {
        roomCode,
        factionId: Math.max(1, Math.floor(factionId)),
        factionName: cleanFactionName,
        createdByUid: user.uid,
        createdByName: displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(roomRef, payload);
      return { ...payload, createdAt: Date.now(), updatedAt: Date.now() };
    }

    const existingRoom = snap.data() as WarRoom;
    await setDoc(
      roomRef,
      {
        roomCode: existingRoom.roomCode,
        factionId: Math.max(1, Math.floor(factionId || existingRoom.factionId)),
        factionName: cleanFactionName || existingRoom.factionName,
        createdByUid: existingRoom.createdByUid,
        createdByName: existingRoom.createdByName,
        createdAt: existingRoom.createdAt,
        updatedAt: serverTimestamp(),
      }
    );
    return {
      ...existingRoom,
      factionId: factionId || existingRoom.factionId,
      factionName: cleanFactionName || existingRoom.factionName,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function fetchWarRoom(roomCodeRaw: string): Promise<WarRoom | null> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google first to join a shared War Room.');
  const roomCode = normalizeRoomCode(roomCodeRaw);
  if (roomCode.length < 4) return null;
  const path = `war_rooms/${roomCode}`;
  try {
    const snap = await getDoc(doc(db, 'war_rooms', roomCode));
    return snap.exists() ? (snap.data() as WarRoom) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export function subscribeToWarRoomClaims(
  roomCodeRaw: string,
  onClaims: (claims: Record<number, WarClaim>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const roomCode = normalizeRoomCode(roomCodeRaw);
  const path = `war_rooms/${roomCode}/claims`;
  const q = query(
    collection(db, 'war_rooms', roomCode, 'claims'),
    where('roomCode', '==', roomCode),
    limit(100)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const now = Date.now();
      const map: Record<number, WarClaim> = {};
      snapshot.forEach((docSnap) => {
        const claim = docSnap.data() as WarClaim;
        if (claim && typeof claim.targetId === 'number' && claim.expiresAt > now) {
          map[claim.targetId] = claim;
        }
      });
      onClaims(map);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped as Error);
      }
    }
  );
}

export async function claimWarTarget(
  roomCodeRaw: string,
  targetId: number,
  targetName: string,
  note?: string,
  ttlMinutes = 5
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with Google first to claim targets.');
  const roomCode = normalizeRoomCode(roomCodeRaw);
  const claimId = String(targetId);
  const path = `war_rooms/${roomCode}/claims/${claimId}`;
  const displayName = (user.displayName || user.email || 'Operator').slice(0, 80);

  try {
    await setDoc(doc(db, 'war_rooms', roomCode, 'claims', claimId), {
      targetId,
      targetName: (targetName || `User_${targetId}`).slice(0, 80),
      roomCode,
      claimedByUid: user.uid,
      claimedByName: displayName,
      note: (note || 'Claimed for hit').slice(0, 160),
      claimedAt: serverTimestamp(),
      expiresAt: Date.now() + ttlMinutes * 60 * 1000,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function releaseWarTargetClaim(
  roomCodeRaw: string,
  targetId: number
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const roomCode = normalizeRoomCode(roomCodeRaw);
  const claimId = String(targetId);
  const path = `war_rooms/${roomCode}/claims/${claimId}`;
  try {
    await deleteDoc(doc(db, 'war_rooms', roomCode, 'claims', claimId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
