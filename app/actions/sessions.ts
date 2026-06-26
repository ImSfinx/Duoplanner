"use server";

import { revalidatePath } from "next/cache";

import type { AttendanceStatus } from "@/lib/types";
import { createSupabaseServerClient } from "@/lib/supabase/server";

interface ActionResult {
  error?: string;
}

export async function createSession(input: {
  title: string;
  description: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
}): Promise<ActionResult> {
  if (!input.title.trim()) {
    return { error: "Title is required." };
  }
  if (input.endTime <= input.startTime) {
    return { error: "End time must be after start time." };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Unauthorized." };
  }

  const { error } = await supabase.from("sessions").insert({
    title: input.title.trim(),
    description: input.description.trim() || null,
    session_date: input.sessionDate,
    start_time: input.startTime,
    end_time: input.endTime,
    creator_id: user.id,
  });

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  return {};
}

export async function updateSession(
  sessionId: string,
  input: {
    title: string;
    description: string;
    sessionDate: string;
    startTime: string;
    endTime: string;
    notes: string;
  },
): Promise<ActionResult> {
  if (!input.title.trim()) {
    return { error: "Title is required." };
  }
  if (input.endTime <= input.startTime) {
    return { error: "End time must be after start time." };
  }

  const supabase = await createSupabaseServerClient();

  const { error } = await supabase
    .from("sessions")
    .update({
      title: input.title.trim(),
      description: input.description.trim() || null,
      session_date: input.sessionDate,
      start_time: input.startTime,
      end_time: input.endTime,
      notes: input.notes,
    })
    .eq("id", sessionId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  return {};
}

export async function deleteSession(sessionId: string): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("sessions").delete().eq("id", sessionId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  return {};
}

export async function updateSessionStatus(sessionId: string, status: AttendanceStatus): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    return { error: "Unauthorized." };
  }

  const { error } = await supabase
    .from("session_status")
    .update({
      status,
    })
    .eq("session_id", sessionId)
    .eq("user_id", user.id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  return {};
}

export async function updateSessionNotes(sessionId: string, notes: string): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("sessions").update({ notes }).eq("id", sessionId);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/dashboard");
  revalidatePath("/calendar");
  return {};
}

