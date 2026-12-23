// Local-first data layer for SHAHINO SOCIAL HUB.
//
// The platform works 100% on-device right now (accounts, isolated client
// workspaces, instant account activation) with data persisted in
// localStorage. When a Firebase project is configured via VITE_FIREBASE_*
// env vars, src/firebase.ts + firestore.rules are ready for the cloud
// migration; until then this module is the single source of truth and the
// UI says so honestly.

import type { Platform } from "./types";

export interface HubUser {
  id: string;
  name: string;
  email: string;
  salt: string;
  passHash: string;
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

interface DB {
  users: HubUser[];
  accounts: Record<string, HubAccount[]>; // userId -> accounts (isolated workspace)
  visits: number;
}

const KEY = "shahino-social-hub-db-v1";
const SESSION_KEY = "shahino-social-hub-session-v1";

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const db = JSON.parse(raw) as DB;
      if (db && Array.isArray(db.users) && db.accounts) return db;
    }
  } catch { /* corrupted storage -> start fresh */ }
  return { users: [], accounts: {}, visits: 0 };
}

function save(db: DB) {
  localStorage.setItem(KEY, JSON.stringify(db));
}

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

async function hash(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function countVisit(): number {
  const db = load();
  db.visits += 1;
  save(db);
  return db.visits;
}

export function currentUser(): HubUser | null {
  const id = localStorage.getItem(SESSION_KEY);
  if (!id) return null;
  return load().users.find((u) => u.id === id) ?? null;
}

export async function register(name: string, email: string, password: string): Promise<HubUser> {
  const db = load();
  const cleanEmail = email.trim().toLowerCase();
  if (!name.trim()) throw new Error("اكتب الاسم");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error("اكتب بريد إلكتروني صحيح");
  if (password.length < 6) throw new Error("كلمة المرور 6 حروف على الأقل");
  if (db.users.some((u) => u.email === cleanEmail)) throw new Error("البريد ده مسجل قبل كده، سجّل دخول");
  const salt = uid();
  const user: HubUser = {
    id: uid(),
    name: name.trim(),
    email: cleanEmail,
    salt,
    passHash: await hash(salt + password),
    role: db.users.length === 0 ? "admin" : "client", // first account = platform admin
    status: "active",
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  db.accounts[user.id] = [];
  save(db);
  localStorage.setItem(SESSION_KEY, user.id);
  return user;
}

export async function login(email: string, password: string): Promise<HubUser> {
  const db = load();
  const user = db.users.find((u) => u.email === email.trim().toLowerCase());
  if (!user || (await hash(user.salt + password)) !== user.passHash)
    throw new Error("البريد أو كلمة المرور غلط");
  if (user.status === "suspended") throw new Error("الحساب موقوف، تواصل مع الإدارة");
  localStorage.setItem(SESSION_KEY, user.id);
  return user;
}

export function logout() {
  localStorage.removeItem(SESSION_KEY);
}

export function myAccounts(userId: string): HubAccount[] {
  return load().accounts[userId] ?? [];
}

/** Instant activation: saving an account makes it active immediately. */
export function saveAccount(
  userId: string,
  platform: Platform,
  slot: number,
  name: string,
  link: string
): HubAccount {
  if (!name.trim()) throw new Error("اكتب اسم الحساب");
  if (!link.trim()) throw new Error("اكتب رابط الحساب أو اسم المستخدم");
  const db = load();
  const list = db.accounts[userId] ?? (db.accounts[userId] = []);
  const now = new Date().toISOString();
  const existing = list.find((a) => a.platform === platform && a.slot === slot);
  if (existing) {
    existing.name = name.trim();
    existing.link = link.trim();
    existing.updatedAt = now;
    save(db);
    return existing;
  }
  const account: HubAccount = {
    id: uid(), platform, slot,
    name: name.trim(), link: link.trim(),
    createdAt: now, updatedAt: now,
  };
  list.push(account);
  save(db);
  return account;
}

export function deleteAccount(userId: string, accountId: string) {
  const db = load();
  db.accounts[userId] = (db.accounts[userId] ?? []).filter((a) => a.id !== accountId);
  save(db);
}

// ---- Platform admin ----
export interface AdminRow extends HubUser { accountCount: number }

export function adminUsers(): AdminRow[] {
  const db = load();
  return db.users.map((u) => ({ ...u, accountCount: (db.accounts[u.id] ?? []).length }));
}

export function adminSetStatus(userId: string, status: "active" | "suspended") {
  const db = load();
  const u = db.users.find((x) => x.id === userId);
  if (u) { u.status = status; save(db); }
}

export function adminDeleteUser(userId: string) {
  const db = load();
  db.users = db.users.filter((u) => u.id !== userId);
  delete db.accounts[userId];
  save(db);
}
