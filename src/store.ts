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
import { DEFAULT_TRENDS, type TrendCategory, type TrendItem } from "./trends";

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

// ---- Orders & scheduling ----
// An order is the client's command/post. Drafts and "publish now"
// orders live in clients/{uid}/posts; scheduled ones live in
// clients/{uid}/scheduledPosts. Actual publishing on a platform only
// starts after that platform's official OAuth app is approved, so a
// "now" order is saved as pending_approval (= awaiting the official
// connection) and is never claimed as published.
export type OrderMode = "draft" | "now" | "scheduled";
export type OrderStatus = "draft" | "pending_approval" | "scheduled";
export type ContentType = "reel" | "story" | "video" | "photo" | "text";
export const CONTENT_TYPES: ContentType[] = ["reel", "story", "video", "photo", "text"];

export interface HubOrder {
  id: string;
  text: string;
  contentType: ContentType;
  mediaUrl: string;
  trends: string[];
  platform: Platform;
  accountId: string;
  accountName: string;
  mode: OrderMode;
  status: OrderStatus;
  scheduledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderInput {
  text: string;
  contentType: ContentType;
  mediaUrl: string;
  trends: string[];
  platform: Platform;
  accountId: string;
  accountName: string;
  mode: OrderMode;
  scheduledAt: string | null;
}

const orderCollection = (mode: OrderMode) =>
  mode === "scheduled" ? "scheduledPosts" : "posts";
const orderStatus = (mode: OrderMode): OrderStatus =>
  mode === "draft" ? "draft" : mode === "scheduled" ? "scheduled" : "pending_approval";

export function watchOrders(
  userId: string,
  cb: (orders: HubOrder[]) => void
): () => void {
  const byCollection: Record<string, HubOrder[]> = { posts: [], scheduledPosts: [] };
  const emit = () => {
    const list = [...byCollection.posts, ...byCollection.scheduledPosts];
    list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    cb(list);
  };
  const unsubs = (["posts", "scheduledPosts"] as const).map((col) =>
    onSnapshot(
      collection(db, "clients", userId, col),
      (snap) => {
        byCollection[col] = snap.docs.map((d) => {
          const o = d.data();
          const status = String(o.status ?? "draft") as OrderStatus;
          return {
            id: d.id,
            text: String(o.text ?? ""),
            contentType: CONTENT_TYPES.includes(o.contentType as ContentType)
              ? (o.contentType as ContentType) : "text",
            mediaUrl: String(o.mediaUrl ?? ""),
            trends: Array.isArray(o.trends) ? o.trends.map(String) : [],
            platform: o.targetPlatform as Platform,
            accountId: String(o.targetAccountId ?? ""),
            accountName: String(o.targetAccountName ?? ""),
            mode: (o.mode as OrderMode) ??
              (status === "scheduled" ? "scheduled" : status === "draft" ? "draft" : "now"),
            status,
            scheduledAt: o.scheduledAt ? String(o.scheduledAt) : null,
            createdAt: String(o.createdAt ?? ""),
            updatedAt: String(o.updatedAt ?? ""),
          };
        });
        emit();
      },
      () => { byCollection[col] = []; emit(); }
    )
  );
  return () => unsubs.forEach((u) => u());
}

export async function saveOrder(
  userId: string,
  input: OrderInput,
  existing?: HubOrder
): Promise<void> {
  if (!input.text.trim()) throw new Error("اكتب نص الأمر أو المنشور");
  if (!CONTENT_TYPES.includes(input.contentType)) throw new Error("اختار نوع المحتوى");
  const mediaUrl = input.contentType === "text" ? "" : input.mediaUrl.trim();
  if (mediaUrl && !/^https?:\/\/\S+$/i.test(mediaUrl))
    throw new Error("رابط الميديا لازم يبدأ بـ https://");
  if (!input.accountId) throw new Error("اختار الحساب اللي هيتنشر عليه");
  if (input.mode === "scheduled") {
    if (!input.scheduledAt) throw new Error("حدد موعد النشر");
    if (new Date(input.scheduledAt).getTime() <= Date.now())
      throw new Error("موعد النشر لازم يكون في المستقبل");
  }
  const col = orderCollection(input.mode);
  const ref = existing
    ? doc(db, "clients", userId, col, existing.id)
    : doc(collection(db, "clients", userId, col));
  try {
    await setDoc(ref, {
      clientId: userId,
      text: input.text.trim(),
      contentType: input.contentType,
      mediaUrl,
      trends: [...new Set(input.trends.map((x) => x.trim()).filter(Boolean))].slice(0, 20),
      targetPlatform: input.platform,
      targetAccountId: input.accountId,
      targetAccountName: input.accountName,
      mode: input.mode,
      status: orderStatus(input.mode),
      delivery: "awaiting_official_connection",
      scheduledAt: input.mode === "scheduled" ? input.scheduledAt : null,
      createdBy: userId,
      createdAt: existing?.createdAt || now(),
      updatedAt: now(),
      updatedAtServer: serverTimestamp(),
    });
    // Editing may move the order between posts and scheduledPosts.
    if (existing && orderCollection(existing.mode) !== col) {
      await deleteDoc(doc(db, "clients", userId, orderCollection(existing.mode), existing.id));
    }
  } catch (err) { throw authError(err); }
}

export async function deleteOrder(userId: string, order: HubOrder): Promise<void> {
  await deleteDoc(doc(db, "clients", userId, orderCollection(order.mode), order.id));
}

// ---- Trends list ----
// Starter defaults live in trends.ts; the platform admin can edit the
// list from the admin panel, saved in config/trends and shown to every
// client. Until the updated Firestore rules are published the config
// doc is unreadable, so clients simply see the built-in defaults.
export function watchTrends(cb: (trends: TrendItem[]) => void): () => void {
  return onSnapshot(
    doc(db, "config", "trends"),
    (snap) => {
      const items = snap.exists() ? snap.data().items : null;
      if (Array.isArray(items) && items.length) {
        cb(items
          .filter((i) => i && typeof i.label === "string" && i.label.trim())
          .map((i) => ({
            category: (["hashtag", "idea", "music", "challenge"].includes(i.category)
              ? i.category : "idea") as TrendCategory,
            label: String(i.label).trim(),
          })));
      } else cb(DEFAULT_TRENDS);
    },
    () => cb(DEFAULT_TRENDS)
  );
}

export async function saveTrends(items: TrendItem[]): Promise<void> {
  const clean = items
    .map((i) => ({ category: i.category, label: i.label.trim() }))
    .filter((i) => i.label)
    .slice(0, 200);
  try {
    await setDoc(doc(db, "config", "trends"), {
      items: clean, updatedAt: now(), updatedAtServer: serverTimestamp(),
    });
  } catch (err) { throw authError(err); }
}

// ---- TikTok Ads ----
// Ad-account metadata only (name + advertiser id). Launching campaigns
// from the hub starts after the ad account is approved/linked through
// TikTok's official flow; nothing is spent from here.
export interface HubAdAccount {
  id: string;
  name: string;
  advertiserId: string;
  status: "awaiting_approval";
  createdAt: string;
  updatedAt: string;
}

export function watchAdAccounts(
  userId: string,
  cb: (accounts: HubAdAccount[]) => void
): () => void {
  return onSnapshot(
    collection(db, "clients", userId, "adAccounts"),
    (snap) => {
      const list: HubAdAccount[] = snap.docs.map((d) => {
        const a = d.data();
        return {
          id: d.id,
          name: String(a.name ?? ""),
          advertiserId: String(a.advertiserId ?? ""),
          status: "awaiting_approval",
          createdAt: String(a.createdAt ?? ""),
          updatedAt: String(a.updatedAt ?? ""),
        };
      });
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      cb(list);
    },
    () => cb([])
  );
}

export async function saveAdAccount(
  userId: string,
  name: string,
  advertiserId: string,
  existing?: HubAdAccount
): Promise<void> {
  if (!name.trim()) throw new Error("اكتب اسم الحساب الإعلاني");
  if (!advertiserId.trim()) throw new Error("اكتب معرّف الحساب الإعلاني");
  const ref = existing
    ? doc(db, "clients", userId, "adAccounts", existing.id)
    : doc(collection(db, "clients", userId, "adAccounts"));
  try {
    await setDoc(ref, {
      clientId: userId,
      provider: "tiktok_ads",
      name: name.trim(),
      advertiserId: advertiserId.trim(),
      status: "awaiting_approval",
      createdAt: existing?.createdAt || now(),
      updatedAt: now(),
      updatedAtServer: serverTimestamp(),
    });
  } catch (err) { throw authError(err); }
}

export async function deleteAdAccount(userId: string, id: string): Promise<void> {
  await deleteDoc(doc(db, "clients", userId, "adAccounts", id));
}

// ---- Editing (montage / CapCut) requests ----
// Requests live in clients/{uid}/media (the existing rules already
// allow the owner and the platform admin to read/update it, so no
// rules change is needed). Status is managed by the admin only in
// the UI; the client sees new / in-progress / ready honestly.
export type EditingStatus = "new" | "in_progress" | "ready";
export interface EditingRequest {
  id: string;
  clientId: string;
  clientName: string;
  clientEmail: string;
  service: string;      // مونتاج / قالب كاب كات / مونتاج كاب كات
  videoType: string;    // ريلز / تيك توك / إعلان / منيو / منتج
  rawUrl: string;
  length: string;
  script: string;
  style: string;
  dueDate: string;
  notes: string;
  status: EditingStatus;
  createdAt: string;
  updatedAt: string;
}
export interface EditingInput {
  service: string; videoType: string; rawUrl: string; length: string;
  script: string; style: string; dueDate: string; notes: string;
}

const toEditing = (id: string, d: Record<string, unknown>): EditingRequest => ({
  id,
  clientId: String(d.clientId ?? ""),
  clientName: String(d.clientName ?? ""),
  clientEmail: String(d.clientEmail ?? ""),
  service: String(d.service ?? ""),
  videoType: String(d.videoType ?? ""),
  rawUrl: String(d.rawUrl ?? ""),
  length: String(d.length ?? ""),
  script: String(d.script ?? ""),
  style: String(d.style ?? ""),
  dueDate: String(d.dueDate ?? ""),
  notes: String(d.notes ?? ""),
  status: (["new", "in_progress", "ready"].includes(String(d.status))
    ? d.status : "new") as EditingStatus,
  createdAt: String(d.createdAt ?? ""),
  updatedAt: String(d.updatedAt ?? ""),
});

export function watchEditingRequests(
  userId: string,
  cb: (requests: EditingRequest[]) => void
): () => void {
  return onSnapshot(
    collection(db, "clients", userId, "media"),
    (snap) => {
      const list = snap.docs
        .filter((d) => d.data().kind === "editing_request")
        .map((d) => toEditing(d.id, d.data()));
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      cb(list);
    },
    () => cb([])
  );
}

export async function saveEditingRequest(
  user: HubUser,
  input: EditingInput
): Promise<void> {
  if (!input.service.trim()) throw new Error("اختار نوع الخدمة");
  if (!input.videoType.trim()) throw new Error("اختار نوع الفيديو");
  const rawUrl = input.rawUrl.trim();
  if (rawUrl && !/^https?:\/\/\S+$/i.test(rawUrl))
    throw new Error("رابط المادة الخام لازم يبدأ بـ https://");
  try {
    await setDoc(doc(collection(db, "clients", user.id, "media")), {
      kind: "editing_request",
      clientId: user.id,
      clientName: user.name,
      clientEmail: user.email,
      service: input.service.trim().slice(0, 80),
      videoType: input.videoType.trim().slice(0, 80),
      rawUrl: rawUrl.slice(0, 1000),
      length: input.length.trim().slice(0, 80),
      script: input.script.trim().slice(0, 2000),
      style: input.style.trim().slice(0, 200),
      dueDate: input.dueDate.trim().slice(0, 40),
      notes: input.notes.trim().slice(0, 1000),
      status: "new",
      createdAt: now(),
      updatedAt: now(),
      updatedAtServer: serverTimestamp(),
    });
  } catch (err) { throw authError(err); }
}

export async function deleteEditingRequest(userId: string, id: string): Promise<void> {
  await deleteDoc(doc(db, "clients", userId, "media", id));
}

/** Admin: every client's editing requests, newest first. */
export async function adminEditingRequests(): Promise<EditingRequest[]> {
  const clients = await getDocs(collection(db, "clients"));
  const all: EditingRequest[] = [];
  for (const c of clients.docs) {
    try {
      const snap = await getDocs(collection(db, "clients", c.id, "media"));
      for (const d of snap.docs) {
        if (d.data().kind === "editing_request") all.push(toEditing(d.id, d.data()));
      }
    } catch { /* skip unreadable client */ }
  }
  all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return all;
}

export async function adminSetEditingStatus(
  clientId: string, id: string, status: EditingStatus
): Promise<void> {
  await updateDoc(doc(db, "clients", clientId, "media", id), {
    status, updatedAt: now(), updatedAtServer: serverTimestamp(),
  });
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
  for (const col of ["socialAccounts", "posts", "scheduledPosts", "adAccounts", "media"]) {
    const docs = await getDocs(collection(db, "clients", userId, col));
    await Promise.all(docs.docs.map((d) => deleteDoc(d.ref)));
  }
  await deleteDoc(doc(db, "clients", userId, "members", userId)).catch(() => {});
  await deleteDoc(doc(db, "users", userId)).catch(() => {});
  await deleteDoc(doc(db, "clients", userId));
}

