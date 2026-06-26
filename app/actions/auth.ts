"use server";

import { redirect } from "next/navigation";

import { USER_EMAILS } from "@/lib/constants";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface LoginResult {
  error?: string;
}

export async function loginWithUsername(username: string, password: string): Promise<LoginResult> {
  const normalizedUsername = username.trim().toLowerCase();
  const email = USER_EMAILS[normalizedUsername];

  if (!email) {
    return { error: "Invalid username." };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error) {
    return { error: "Invalid credentials." };
  }

  return {};
}

export async function logout() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}

