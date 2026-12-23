import { doc, getDoc } from "firebase/firestore";
import { db } from "./firebase";

export interface SessionProfile {
  uid: string;
  displayName: string;
  clientId: string | null;
  role: "platform_admin" | "client_admin" | "editor" | "viewer";
}

/**
 * Reads the signed-in user's profile. Membership and role must be provisioned
 * by a trusted admin function; never accept clientId/role from a signup form.
 */
export async function loadSessionProfile(uid: string): Promise<SessionProfile> {
  const snap = await getDoc(doc(db, "users", uid));
  if (!snap.exists()) throw new Error("User profile is not provisioned.");
  const data = snap.data();
  return {
    uid,
    displayName: String(data.displayName ?? ""),
    clientId: data.clientId ? String(data.clientId) : null,
    role: data.role,
  };
}
