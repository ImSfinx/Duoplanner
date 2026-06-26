"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Profile, SessionRow, SessionStatusRow, SessionWithMeta } from "@/lib/types";

interface UseDuoPlannerDataResult {
  loading: boolean;
  sessions: SessionWithMeta[];
  profiles: Profile[];
  refresh: () => Promise<void>;
}

export function useDuoPlannerData(): UseDuoPlannerDataResult {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [loading, setLoading] = useState(true);
  const [sessions, setSessions] = useState<SessionWithMeta[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [profilesResult, sessionsResult, statusResult] = await Promise.all([
      supabase.from("profiles").select("*").order("username", { ascending: true }),
      supabase.from("sessions").select("*").order("session_date", { ascending: true }).order("start_time", { ascending: true }),
      supabase.from("session_status").select("*"),
    ]);

    if (profilesResult.error || sessionsResult.error || statusResult.error) {
      setLoading(false);
      return;
    }

    const profileRows = profilesResult.data as Profile[];
    const sessionRows = sessionsResult.data as SessionRow[];
    const statusRows = statusResult.data as SessionStatusRow[];

    const profileMap = new Map(profileRows.map((p) => [p.id, p]));
    const statusesBySession = statusRows.reduce(
      (acc, row) => {
        acc[row.session_id] = acc[row.session_id] ? [...acc[row.session_id], row] : [row];
        return acc;
      },
      {} as Record<string, SessionStatusRow[]>,
    );

    const hydratedSessions: SessionWithMeta[] = sessionRows.map((session) => ({
      ...session,
      creator: profileMap.get(session.creator_id),
      statuses: statusesBySession[session.id] ?? [],
    }));

    setProfiles(profileRows);
    setSessions(hydratedSessions);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const channel = supabase
      .channel("duoplanner-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "sessions" }, () => loadData())
      .on("postgres_changes", { event: "*", schema: "public", table: "session_status" }, () => loadData())
      .on("postgres_changes", { event: "*", schema: "public", table: "profiles" }, () => loadData())
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadData, supabase]);

  return { loading, sessions, profiles, refresh: loadData };
}

