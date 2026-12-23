import { doc, getDoc } from "firebase/firestore";
import { ADMIN_EMAIL, db } from "./firebase";

export interface SessionProfile {
  uid: string;
  displayName: string;
  clientId: string | null;
  role: "platform_admin" | "client_admin" | "editor" | "viewer";
}

/**
 * Reads the signed-in user's profile. Each client's workspace id is their
 * own uid (enforced in firestore.rules); the platform admin is ADMIN_EMAIL.
 */
export async function loadSessionProfile(uid: string): Promise<SessionProfile> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) throw new Error("User profile is not provisioned.");
  const data = snap.data();
  return {
    uid,
    displayName: String(data.displayName ?? ""),
    clientId: data.clientId ? String(data.clientId) : null,
    role: String(data.email ?? "").toLowerCase() === ADMIN_EMAIL ? "platform_admin" : "client_admin",
  };
}
