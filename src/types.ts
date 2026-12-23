export type Platform =
  | "snapchat" | "tiktok" | "instagram"
  | "facebook" | "youtube" | "other";
export type SubscriptionStatus =
  | "trial" | "active" | "past_due" | "suspended" | "cancelled";
export type MemberRole = "client_admin" | "editor" | "viewer";

export interface ClientBrand {
  displayName: string;
  logoPath?: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor?: string;
}

export interface Client {
  id: string;
  name: string;
  status: "active" | "suspended";
  brand: ClientBrand;
  createdAt: string;
  updatedAt: string;
}

export interface SocialAccount {
  id: string;
  platform: Platform;
  slot: 1 | 2 | 3 | 4 | 5;
  displayName: string;
  username?: string;
  avatarUrl?: string;
  connectionStatus: "empty" | "pending" | "connected" | "expired" | "error";
  permissions: string[];
  // Never store access/refresh tokens in this client-readable model.
  connectedAt?: string;
  lastCheckedAt?: string;
}

export interface Subscription {
  id: string;
  clientId: string;
  planName: string;
  status: SubscriptionStatus;
  startsAt: string;
  endsAt: string;
  amount?: number;
  currency?: "SAR" | "EGP" | "USD";
  paymentMethod?: string;
  paymentReference?: string;
  paidAt?: string;
  notes?: string;
  updatedBy: string;
}

export interface SocialPost {
  id: string;
  clientId: string;
  text: string;
  mediaIds: string[];
  targetAccounts: Array<{ platform: Platform; accountId: string }>;
  status:
    | "draft" | "pending_approval" | "approved" | "scheduled"
    | "publishing" | "published" | "failed" | "cancelled";
  scheduledAt?: string;
  publishedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
