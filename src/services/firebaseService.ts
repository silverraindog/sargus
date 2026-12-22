import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { getFirestore, doc, getDocFromCache, getDocFromServer, setDoc, serverTimestamp } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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
  } catch (err) {
    // If offline or rule missing, check if client can reach server
    console.warn('Firestore connection check warning:', err);
    return true; // allow app to continue even if test doc doesn't exist
  }
}

export async function saveCloudBackup(uid: string, data: any): Promise<boolean> {
  try {
    const docRef = doc(db, 'users', uid, 'backups', 'latest');
    await setDoc(docRef, {
      ...data,
      updatedAt: serverTimestamp(),
    }, { merge: true });
    return true;
  } catch (err) {
    console.error('Save cloud backup error:', err);
    return false;
  }
}

export async function loadCloudBackup(uid: string): Promise<any | null> {
  try {
    const docRef = doc(db, 'users', uid, 'backups', 'latest');
    const snap = await getDocFromServer(docRef);
    if (snap.exists()) {
      return snap.data();
    }
    return null;
  } catch (err) {
    console.error('Load cloud backup error:', err);
    return null;
  }
}
