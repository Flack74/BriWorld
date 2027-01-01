import { api } from "./api";

/** Keep only the identity fields needed by the navigation, scoped to the
 * current session. Profile edits can seed the same in-memory query cache. */
export type AccountIdentity = { username?: string; avatar_url?: string };
export const accountIdentityKey = (token: string | null) => ["account-identity", token] as const;
export function accountIdentity(data: AccountIdentity): AccountIdentity {
  return {username: data.username, avatar_url: data.avatar_url};
}
export async function fetchAccountIdentity(signal: AbortSignal): Promise<AccountIdentity> {
  return accountIdentity(await api.getProfile(signal) as AccountIdentity);
}
