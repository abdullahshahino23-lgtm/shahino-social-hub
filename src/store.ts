// Cloud data layer for SHAHINO SOCIAL HUB (Firebase Auth + Firestore).
//
// Every client gets an isolated workspace at clients/{uid} with their
// social accounts in clients/{uid}/socialAccounts/{platform}_{slot}.
// firestore.rules enforces that a client can only touch their own
// workspace; the platform admin (ADMIN_EMAIL) can manage all clients.
// Saving an account activates it instantly — no review step.

import {
  createUserWithEmailAndPassword, onAuthStateChanged, signInWithEmailAndPassword,
  signOut, updateProfile, type User,
} from "firebase/auth";
import {
  collection, deleteDoc, doc, getDoc, getDocs, onSnapshot,
  runTransaction, serverTimestamp, setDoc, updateDoc,
} from "firebase/firestore";
import { ADMIN_EMAIL, auth, db } from "./firebase";
import type { Platform } from "./types";

export interface HubUser {
  id: string;
  name: string;
  email: string;
  role: "admin" | "client";
  status: "active" | "suspended";
  createdAt: string;
}

export interface HubAccount {
  id: string;
  platform: Platform;
  slot: number; // 1..5
  name: string;
  link: string;
  createdAt: string;
  updatedAt: string;
}

const now = () => new Date().toISOString();

function authError(err: unknown): Error {
  const code = (err as { code?: string })?.code ?? "";
  const map: Record<string, string> = {
    "auth/email-already-in-use": "البريد ده مسجل قبل كده، سجّل دخول",
    "auth/invalid-email": "اكتب بريد إلكتروني صحيح",
    "auth/weak-password": "كلمة المرور 6 حروف على الأقل",
    "auth/invalid-credential": "البريد أو كلمة المرور غلط",
    "auth/user-not-found": "البريد أو كلمة المرور غلط",
    "auth/wrong-password": "البريد أو كلمة المرور غلط",
    "auth/too-many-requests": "محاولات كتير، استنى شوية وجرّب تاني",
    "auth/network-request-failed": "مفيش اتصال بالإنترنت، جرّب تاني",
    "permission-denied": "الخدمة السحابية لسه بتتجهز، جرّب بعد شوية",
  };
  return new Error(map[code] ?? "حصلت مشكلة، جرّب تاني");
}

/** Create the client's profile + isolated workspace if missing. */
async function ensureWorkspace(user: User, name?: string): Promise<HubUser> {
  const email = (user.email ?? "").toLowerCase();
  const displayName = name?.trim() || user.displayName || email.split("@")[0];
  const clientRef = doc(db, "clients", user.uid);
  const snap = await getDoc(clientRef);
  if (!snap.exists()) {
    await setDoc(clientRef, {
      ownerUid: user.uid,
      name: displayName,
      email,
      status: "active",
      brand: { displayName, primaryColor: "#0b1220", secondaryColor: "#f5c518" },
      createdAt: now(),
      updatedAt: now(),
    });
    await setDoc(doc(db, "clients", user.uid, "members", user.uid), {
      role: "client_admin", email, createdAt: now(),
    });
    await setDoc(doc(db, "users", user.uid), {
      displayName, email, clientId: user.uid, createdAt: now(), updatedAt: now(),
    });
    return {
      id: user.uid, name: displayName, email,
      role: email === ADMIN_EMAIL ? "admin" : "client",
      status: "active", createdAt: now(),
    };
  }
  const data = snap.data();
  return {
    id: user.uid,
    name: String(data.name ?? displayName),
    email,
    role: email === ADMIN_EMAIL ? "admin" : "client",
    status: data.status === "suspended" ? "suspended" : "active",
    createdAt: String(data.createdAt ?? now()),
  };
}

export function subscribeAuth(cb: (u: HubUser | null) => void): () => void {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) { cb(null); return; }
    try { cb(await ensureWorkspace(user)); }
    catch { cb(null); }
  });
}

export async function register(name: string, email: string, password: string): Promise<HubUser> {
  if (!name.trim()) throw new Error("اكتب الاسم");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw new Error("اكتب بريد إلكتروني صحيح");
  if (password.length < 6) throw new Error("كلمة المرور 6 حروف على الأقل");
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    await updateProfile(cred.user, { displayName: name.trim() }).catch(() => {});
    return await ensureWorkspace(cred.user, name);
  } catch (err) { throw authError(err); }
}

export async function login(email: string, password: string): Promise<HubUser> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
    const user = await ensureWorkspace(cred.user);
    if (user.status === "suspended") {
      await signOut(auth).catch(() => {});
      throw new Error("الحساب موقوف، تواصل مع الإدارة");
    }
    return user;
  } catch (err) {
    if (err instanceof Error && err.message.includes("موقوف")) throw err;
    throw authError(err);
  }
}

export async function logout(): Promise<void> {
  await signOut(auth).catch(() => {});
}

export async function countVisit(): Promise<number> {
  const ref = doc(db, "stats", "visits");
  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      const next = (snap.exists() ? Number(snap.data().count ?? 0) : 0) + 1;
      tx.set(ref, { count: next }, { merge: true });
      return next;
    });
  } catch {
    try {
      const snap = await getDoc(ref);
      return snap.exists() ? Number(snap.data().count ?? 0) : 0;
    } catch { return 0; }
  }
}

export function watchAccounts(
  userId: string,
  cb: (accounts: HubAccount[]) => void
): () => void {
  return onSnapshot(
    collection(db, "clients", userId, "socialAccounts"),
    (snap) => {
      const list: HubAccount[] = snap.docs.map((d) => {
        const a = d.data();
        return {
          id: d.id,
          platform: a.platform as Platform,
          slot: Number(a.slot),
          name: String(a.name ?? a.displayName ?? ""),
          link: String(a.link ?? ""),
          createdAt: String(a.createdAt ?? ""),
          updatedAt: String(a.updatedAt ?? ""),
        };
      });
      list.sort((x, y) => x.platform.localeCompare(y.platform) || x.slot - y.slot);
      cb(list);
    },
    () => cb([])
  );
}

/** Instant activation: saving an account makes it active immediately. */
export async function saveAccount(
  userId: string,
  platform: Platform,
  slot: number,
  name: string,
  link: string
): Promise<void> {
  if (!name.trim()) throw new Error("اكتب اسم الحساب");
  if (!link.trim()) throw new Error("اكتب رابط الحساب أو اسم المستخدم");
  const ref = doc(db, "clients", userId, "socialAccounts", `${platform}_${slot}`);
  try {
    const existing = await getDoc(ref);
    await setDoc(ref, {
      platform, slot,
      name: name.trim(),
      displayName: name.trim(),
      link: link.trim(),
      connectionStatus: "connected",
      permissions: [],
      createdAt: existing.exists() ? String(existing.data().createdAt ?? now()) : now(),
      updatedAt: now(),
      updatedAtServer: serverTimestamp(),
    });
  } catch (err) { throw authError(err); }
}

export async function deleteAccount(userId: string, accountId: string): Promise<void> {
  await deleteDoc(doc(db, "clients", userId, "socialAccounts", accountId));
}

// ---- Platform admin ----
export interface AdminRow extends HubUser { accountCount: number }

export async function adminUsers(): Promise<AdminRow[]> {
  const snap = await getDocs(collection(db, "clients"));
  const rows: AdminRow[] = [];
  for (const d of snap.docs) {
    const data = d.data();
    let accountCount = 0;
    try {
      accountCount = (await getDocs(collection(db, "clients", d.id, "socialAccounts"))).size;
    } catch { /* count stays 0 */ }
    rows.push({
      id: d.id,
      name: String(data.name ?? ""),
      email: String(data.email ?? ""),
      role: String(data.email ?? "").toLowerCase() === ADMIN_EMAIL ? "admin" : "client",
      status: data.status === "suspended" ? "suspended" : "active",
      createdAt: String(data.createdAt ?? ""),
      accountCount,
    });
  }
  rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return rows;
}

export async function adminSetStatus(userId: string, status: "active" | "suspended"): Promise<void> {
  await updateDoc(doc(db, "clients", userId), { status, updatedAt: now() });
}

export async function adminDeleteUser(userId: string): Promise<void> {
  const accounts = await getDocs(collection(db, "clients", userId, "socialAccounts"));
  await Promise.all(accounts.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, "clients", userId, "members", userId)).catch(() => {});
  await deleteDoc(doc(db, "users", userId)).catch(() => {});
  await deleteDoc(doc(db, "clients", userId));
}

