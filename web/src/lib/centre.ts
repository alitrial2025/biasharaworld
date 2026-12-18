import { supabase } from "./supabase";
export type Centre = {
  owner?: boolean;
  operator: boolean;
  canAdmin: boolean;
  factor: boolean;
  suspended: boolean;
  seen?: string;
  industry?: string;
  devices: { device: string; current: boolean; updated: string }[];
  cases: {
    id: string;
    topic: string;
    message: string;
    reply?: string;
    state: string;
    updated_at: string;
  }[];
  notices?: { id: string; message: string; created_at: string }[];
  alerts?: { text: string; path: string }[];
  grant?: { ends_at: string; platform_campaigns: { sponsor: string } };
  code?: string;
  referral?: string;
  rewards: number;
  plan?: { trialEndsAt?: string; status: string };
};
export async function accountApi<T = Centre>(
  body?: object,
  path = "/api/centre",
): Promise<T> {
  const {
    data: { session },
  } = await supabase().auth.getSession();
  if (!session) throw Error("Sign in to continue.");
  const res = await fetch(path, {
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(30000),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Please retry.");
  return result;
}
