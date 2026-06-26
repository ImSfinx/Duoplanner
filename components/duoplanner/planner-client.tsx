"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { addMonths, format, isAfter, isBefore, isSameMonth, parseISO, startOfDay } from "date-fns";
import { motion } from "framer-motion";
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  LoaderCircle,
  Plus,
  StickyNote,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { createSession, deleteSession, updateSession, updateSessionNotes, updateSessionStatus } from "@/app/actions/sessions";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ATTENDANCE_STATUSES, STATUS_LABELS } from "@/lib/constants";
import { buildMonthMatrix, formatSessionDate, formatSessionTime, isSameCalendarDay, isTodayDate } from "@/lib/date";
import type { AttendanceStatus, SessionWithMeta } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useDuoPlannerData } from "@/hooks/use-duoplanner-data";

type PlannerView = "dashboard" | "calendar";

interface PlannerClientProps {
  view: PlannerView;
  currentUserId: string;
}

interface SessionFormState {
  title: string;
  description: string;
  sessionDate: string;
  startTime: string;
  endTime: string;
}

function defaultFormForDate(date: Date): SessionFormState {
  return {
    title: "",
    description: "",
    sessionDate: format(date, "yyyy-MM-dd"),
    startTime: "10:00",
    endTime: "11:00",
  };
}

function timeToMinutes(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(totalMinutes: number) {
  const safeMinutes = Math.max(0, Math.min(23 * 60 + 45, totalMinutes));
  const hours = String(Math.floor(safeMinutes / 60)).padStart(2, "0");
  const minutes = String(safeMinutes % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function statusVariant(status: AttendanceStatus): "green" | "yellow" | "red" | "blue" {
  if (status === "going") return "green";
  if (status === "maybe") return "yellow";
  if (status === "cant") return "red";
  return "blue";
}

export function PlannerClient({ view, currentUserId }: PlannerClientProps) {
  const { loading, sessions, profiles } = useDuoPlannerData();
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [formState, setFormState] = useState<SessionFormState>(defaultFormForDate(new Date()));
  const [editForm, setEditForm] = useState<SessionFormState | null>(null);
  const [notesDraft, setNotesDraft] = useState("");
  const [isPending, startTransition] = useTransition();
  const [isAutosaving, setIsAutosaving] = useState(false);
  const [createCalendarOpen, setCreateCalendarOpen] = useState(false);
  const [createCalendarMonth, setCreateCalendarMonth] = useState(parseISO(format(new Date(), "yyyy-MM-dd")));

  const monthDays = useMemo(() => buildMonthMatrix(currentMonth), [currentMonth]);
  const selectedSession = useMemo(
    () => sessions.find((session) => session.id === selectedSessionId) ?? null,
    [selectedSessionId, sessions],
  );

  const todaySessions = useMemo(() => sessions.filter((s) => isSameCalendarDay(s.session_date, new Date())), [sessions]);
  const upcomingSessions = useMemo(() => {
    const now = new Date();
    return sessions.filter((s) => isAfter(parseISO(`${s.session_date}T${s.start_time}`), now)).slice(0, 8);
  }, [sessions]);

  const nextSession = upcomingSessions[0];

  const sessionsThisWeek = useMemo(() => {
    const now = startOfDay(new Date());
    return sessions.filter((s) => {
      const date = startOfDay(parseISO(s.session_date));
      const diff = (date.getTime() - now.getTime()) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff < 7;
    }).length;
  }, [sessions]);

  const sessionsThisMonth = useMemo(
    () => sessions.filter((s) => isSameMonth(parseISO(s.session_date), new Date())).length,
    [sessions],
  );

  const pendingMyResponseSessions = useMemo(
    () =>
      sessions
        .filter((session) => {
          if (session.creator_id === currentUserId) return false;
          const myStatus = session.statuses.find((statusRow) => statusRow.user_id === currentUserId);
          return myStatus?.status === "waiting";
        })
        .sort((a, b) => {
          const aDate = parseISO(`${a.session_date}T${a.start_time}`).getTime();
          const bDate = parseISO(`${b.session_date}T${b.start_time}`).getTime();
          return aDate - bDate;
        }),
    [currentUserId, sessions],
  );

  const sessionsForSelectedDate = useMemo(
    () => sessions.filter((session) => isSameCalendarDay(session.session_date, selectedDate)),
    [selectedDate, sessions],
  );

  useEffect(() => {
    if (!selectedSession) return;
    setNotesDraft(selectedSession.notes);
    setEditForm({
      title: selectedSession.title,
      description: selectedSession.description ?? "",
      sessionDate: selectedSession.session_date,
      startTime: selectedSession.start_time.slice(0, 5),
      endTime: selectedSession.end_time.slice(0, 5),
    });
  }, [selectedSession]);

  useEffect(() => {
    if (!selectedSession) return;
    if (notesDraft === selectedSession.notes) return;

    const handle = window.setTimeout(() => {
      setIsAutosaving(true);
      startTransition(async () => {
        const result = await updateSessionNotes(selectedSession.id, notesDraft);
        setIsAutosaving(false);
        if (result.error) {
          toast.error(result.error);
          return;
        }
        toast.success("Saved");
      });
    }, 900);

    return () => window.clearTimeout(handle);
  }, [notesDraft, selectedSession]);

  const countDownLabel = useMemo(() => {
    if (!nextSession) return "No upcoming sessions";
    const diff = parseISO(`${nextSession.session_date}T${nextSession.start_time}`).getTime() - Date.now();
    const hours = Math.max(0, Math.floor(diff / (1000 * 60 * 60)));
    const minutes = Math.max(0, Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60)));
    return `${hours}h ${minutes}m`;
  }, [nextSession]);

  function submitCreate() {
    startTransition(async () => {
      const result = await createSession(formState);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Session created");
      setCreateOpen(false);
      setFormState(defaultFormForDate(selectedDate));
    });
  }

  function submitEdit() {
    if (!selectedSession || !editForm) return;
    startTransition(async () => {
      const result = await updateSession(selectedSession.id, {
        ...editForm,
        notes: notesDraft,
      });
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Saved");
      setEditMode(false);
    });
  }

  function onStatusChange(sessionId: string, value: AttendanceStatus) {
    startTransition(async () => {
      const result = await updateSessionStatus(sessionId, value);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Saved");
    });
  }

  function onDelete() {
    if (!selectedSession) return;
    startTransition(async () => {
      const result = await deleteSession(selectedSession.id);
      if (result.error) {
        toast.error(result.error);
        return;
      }
      toast.success("Deleted successfully");
      setSelectedSessionId(null);
    });
  }

  if (loading) {
    return (
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-56 lg:col-span-2" />
        <Skeleton className="h-56" />
        <Skeleton className="h-72 lg:col-span-3" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-zinc-100">{view === "dashboard" ? "Dashboard" : "Calendar"}</h2>
          <p className="text-sm text-zinc-400">
            {view === "dashboard"
              ? "Live overview of your planning sessions."
              : "Plan sessions and collaborate in realtime."}
          </p>
        </div>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="size-4" /> Quick Create Session
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create session</DialogTitle>
              <DialogDescription>Plan your next work session.</DialogDescription>
            </DialogHeader>
            <div className="mt-4 grid gap-4">
              <div className="space-y-2">
                <Label>Title</Label>
                <Input value={formState.title} onChange={(e) => setFormState((f) => ({ ...f, title: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <Textarea
                  value={formState.description}
                  onChange={(e) => setFormState((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Date</Label>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full justify-start font-normal"
                    onClick={() => {
                      setCreateCalendarMonth(parseISO(formState.sessionDate));
                      setCreateCalendarOpen((prev) => !prev);
                    }}
                  >
                    <Calendar className="size-4" />
                    {formatSessionDate(formState.sessionDate)}
                  </Button>
                </div>
                <div className="space-y-2">
                  <Label>Start Time</Label>
                  <TimeSlider
                    value={formState.startTime}
                    minMinutes={0}
                    maxMinutes={timeToMinutes(formState.endTime) - 15}
                    onChange={(newTime) => {
                      setFormState((prev) => ({
                        ...prev,
                        startTime: newTime,
                        endTime:
                          timeToMinutes(prev.endTime) <= timeToMinutes(newTime)
                            ? minutesToTime(Math.min(timeToMinutes(newTime) + 60, 23 * 60 + 45))
                            : prev.endTime,
                      }));
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>End Time</Label>
                  <TimeSlider
                    value={formState.endTime}
                    minMinutes={timeToMinutes(formState.startTime) + 15}
                    maxMinutes={23 * 60 + 45}
                    onChange={(newTime) => setFormState((prev) => ({ ...prev, endTime: newTime }))}
                  />
                </div>
              </div>
              {createCalendarOpen ? (
                <div className="rounded-xl border border-white/10 bg-zinc-900/60 p-3">
                  <DatePickerPanel
                    month={createCalendarMonth}
                    selectedDate={formState.sessionDate}
                    onMonthChange={setCreateCalendarMonth}
                    onSelectDate={(value) => {
                      setFormState((prev) => ({ ...prev, sessionDate: value }));
                      setCreateCalendarOpen(false);
                    }}
                  />
                </div>
              ) : null}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button onClick={submitCreate} disabled={isPending}>
                {isPending ? <LoaderCircle className="size-4 animate-spin" /> : "Create"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {view === "dashboard" ? (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Today&apos;s sessions</CardTitle>
                <CardDescription>{todaySessions.length} scheduled</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {todaySessions.length ? (
                  todaySessions.map((session) => (
                    <button
                      key={session.id}
                      onClick={() => setSelectedSessionId(session.id)}
                      className="w-full rounded-xl border border-white/10 bg-zinc-900/60 p-4 text-left transition hover:border-blue-500/50"
                    >
                      <p className="font-medium text-zinc-100">{session.title}</p>
                      <p className="mt-1 text-sm text-zinc-400">{formatSessionTime(session.start_time, session.end_time)}</p>
                    </button>
                  ))
                ) : (
                  <EmptyState />
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Next session countdown</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-4xl font-semibold tracking-tight text-blue-300">{countDownLabel}</p>
                <p className="mt-2 text-sm text-zinc-400">{nextSession ? nextSession.title : "Nothing on schedule yet."}</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div className="space-y-4">
              <StatCard label="Sessions this week" value={String(sessionsThisWeek)} icon={CalendarDays} />
              <StatCard label="Sessions this month" value={String(sessionsThisMonth)} icon={Clock3} />
            </div>
            <Card className="lg:max-w-2xl">
              <CardHeader>
                <CardTitle>Needs your response</CardTitle>
                <CardDescription>
                  Partner-created sessions waiting on your status ({pendingMyResponseSessions.length})
                </CardDescription>
              </CardHeader>
              <CardContent>
                {pendingMyResponseSessions.length ? (
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {pendingMyResponseSessions.map((session) => {
                      const creatorName = session.creator?.display_name || session.creator?.username || "Partner";
                      const myStatus = session.statuses.find((statusRow) => statusRow.user_id === currentUserId);
                      const statusValue: AttendanceStatus = myStatus?.status ?? "waiting";

                      return (
                        <div
                          key={session.id}
                          className="h-14 rounded-xl border border-white/10 bg-zinc-900/60 px-3 transition hover:border-blue-500/40"
                        >
                          <div className="flex h-full items-center justify-between gap-3">
                            <button className="min-w-0 flex-1 text-left" onClick={() => setSelectedSessionId(session.id)}>
                              <div>
                                <p className="truncate text-sm font-medium text-zinc-100">{session.title}</p>
                                <p className="truncate text-xs text-zinc-400">
                                  {formatSessionDate(session.session_date)} · {formatSessionTime(session.start_time, session.end_time)}
                                </p>
                                <p className="truncate text-[11px] text-zinc-500">Created by {creatorName}</p>
                              </div>
                            </button>
                            <Badge variant="blue">Waiting</Badge>
                            <Select
                              value={statusValue}
                              onValueChange={(value) => onStatusChange(session.id, value as AttendanceStatus)}
                            >
                              <SelectTrigger className="h-9 w-44">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ATTENDANCE_STATUSES.map((item) => (
                                  <SelectItem key={item} value={item}>
                                    {STATUS_LABELS[item]}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <EmptyState message="No pending responses." subMessage="You are up to date on partner sessions." />
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Upcoming sessions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {upcomingSessions.length ? (
                  upcomingSessions.map((session) => (
                    <motion.button
                      layout
                      key={session.id}
                      className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-zinc-900/60 p-3 text-left hover:border-blue-500/50"
                      onClick={() => setSelectedSessionId(session.id)}
                    >
                      <div>
                        <p className="font-medium text-zinc-100">{session.title}</p>
                        <p className="text-sm text-zinc-400">{formatSessionDate(session.session_date)}</p>
                      </div>
                      <p className="text-sm text-zinc-300">{formatSessionTime(session.start_time, session.end_time)}</p>
                    </motion.button>
                  ))
                ) : (
                  <EmptyState />
                )}
              </CardContent>
            </Card>
            <SmallCalendar
              monthDays={monthDays}
              currentMonth={currentMonth}
              sessions={sessions}
              selectedDate={selectedDate}
              onSelect={(date) => {
                setSelectedDate(date);
                setCurrentMonth(date);
              }}
            />
          </div>
        </>
      ) : (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Monthly planner</CardTitle>
                <CardDescription>{format(currentMonth, "MMMM yyyy")}</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="outline" size="icon" onClick={() => setCurrentMonth((prev) => addMonths(prev, -1))}>
                  <ChevronLeft className="size-4" />
                </Button>
                <Button variant="outline" onClick={() => setCurrentMonth(new Date())}>
                  Today
                </Button>
                <Button variant="outline" size="icon" onClick={() => setCurrentMonth((prev) => addMonths(prev, 1))}>
                  <ChevronRight className="size-4" />
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-7 gap-2 text-xs text-zinc-500">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
                <div key={day} className="py-2 text-center uppercase">
                  {day}
                </div>
              ))}
              {monthDays.map((day) => {
                const daySessions = sessions.filter((session) => isSameCalendarDay(session.session_date, day));
                return (
                  <button
                    key={day.toISOString()}
                    onClick={() => setSelectedDate(day)}
                    className={cn(
                      "min-h-24 rounded-xl border p-2 text-left transition",
                      isSameMonth(day, currentMonth)
                        ? "border-white/10 bg-zinc-900/50"
                        : "border-white/5 bg-zinc-900/20 text-zinc-600",
                      isTodayDate(day) && "border-blue-400/70",
                      isBefore(day, startOfDay(new Date())) && "opacity-90",
                    )}
                  >
                    <p className="text-xs font-medium">{format(day, "d")}</p>
                    <div className="mt-2 space-y-1">
                      {daySessions.slice(0, 3).map((session) => (
                        <div
                          key={session.id}
                          className="truncate rounded-md bg-blue-500/15 px-2 py-1 text-[11px] text-blue-200"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedSessionId(session.id);
                          }}
                        >
                          {session.title}
                        </div>
                      ))}
                      {daySessions.length > 3 && <p className="text-[11px] text-zinc-500">+{daySessions.length - 3} more</p>}
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{format(selectedDate, "EEE, MMM d")}</CardTitle>
          <CardDescription>Sessions on this day</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {sessionsForSelectedDate.length ? (
            sessionsForSelectedDate.map((session) => (
              <button
                key={session.id}
                onClick={() => setSelectedSessionId(session.id)}
                className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-zinc-900/50 p-3 text-left hover:border-blue-500/50"
              >
                <div>
                  <p className="font-medium text-zinc-100">{session.title}</p>
                  <p className="text-sm text-zinc-400">{session.description || "No description"}</p>
                </div>
                <p className="text-sm text-zinc-300">{formatSessionTime(session.start_time, session.end_time)}</p>
              </button>
            ))
          ) : (
            <EmptyState />
          )}
        </CardContent>
      </Card>

      {selectedSession && (
        <aside className="fixed inset-y-0 right-0 z-50 w-full max-w-xl overflow-y-auto border-l border-white/10 bg-zinc-950/95 p-5 backdrop-blur-xl">
          <div className="space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-wider text-zinc-500">Session</p>
                <h3 className="text-xl font-semibold text-zinc-100">{selectedSession.title}</h3>
              </div>
              <Button variant="ghost" onClick={() => setSelectedSessionId(null)}>
                Close
              </Button>
            </div>

            <div className="rounded-xl border border-white/10 bg-zinc-900/60 p-4">
              {editMode && editForm ? (
                <div className="space-y-3">
                  <Input value={editForm.title} onChange={(e) => setEditForm((prev) => (prev ? { ...prev, title: e.target.value } : prev))} />
                  <Textarea
                    value={editForm.description}
                    onChange={(e) => setEditForm((prev) => (prev ? { ...prev, description: e.target.value } : prev))}
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <Input
                      type="date"
                      value={editForm.sessionDate}
                      onChange={(e) => setEditForm((prev) => (prev ? { ...prev, sessionDate: e.target.value } : prev))}
                    />
                    <Input
                      type="time"
                      value={editForm.startTime}
                      onChange={(e) => setEditForm((prev) => (prev ? { ...prev, startTime: e.target.value } : prev))}
                    />
                    <Input
                      type="time"
                      value={editForm.endTime}
                      onChange={(e) => setEditForm((prev) => (prev ? { ...prev, endTime: e.target.value } : prev))}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setEditMode(false)}>
                      Cancel
                    </Button>
                    <Button onClick={submitEdit} disabled={isPending}>
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-sm text-zinc-300">{selectedSession.description || "No description."}</p>
                  <p className="text-sm text-zinc-400">Creator: {selectedSession.creator?.display_name || selectedSession.creator?.username || "Unknown"}</p>
                  <p className="text-sm text-zinc-400">{formatSessionDate(selectedSession.session_date)}</p>
                  <p className="text-sm text-zinc-400">
                    {formatSessionTime(selectedSession.start_time, selectedSession.end_time)}
                  </p>
                </div>
              )}
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Status</CardTitle>
                <CardDescription>Live attendance for both users</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {selectedSession.statuses.map((statusRow) => {
                  const profile = profiles.find((p) => p.id === statusRow.user_id);
                  const mine = statusRow.user_id === currentUserId;
                  return (
                    <div key={statusRow.id} className="flex items-center justify-between gap-2 rounded-xl border border-white/10 p-2.5">
                      <span className="text-sm text-zinc-200">{profile?.display_name || profile?.username || "User"}</span>
                      {mine ? (
                        <Select
                          value={statusRow.status}
                          onValueChange={(value) => onStatusChange(selectedSession.id, value as AttendanceStatus)}
                        >
                          <SelectTrigger className="w-40">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {ATTENDANCE_STATUSES.map((item) => (
                              <SelectItem key={item} value={item}>
                                {STATUS_LABELS[item]}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Badge variant={statusVariant(statusRow.status)}>{STATUS_LABELS[statusRow.status]}</Badge>
                      )}
                    </div>
                  );
                })}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Shared notes</CardTitle>
                <CardDescription>Autosaves live for both partners</CardDescription>
              </CardHeader>
              <CardContent>
                <Textarea value={notesDraft} onChange={(e) => setNotesDraft(e.target.value)} className="min-h-40" />
                <p className="mt-2 text-xs text-zinc-500">{isAutosaving ? "Saving..." : "Synced"}</p>
              </CardContent>
            </Card>

            <div className="flex flex-wrap justify-end gap-2">
              {selectedSession.creator_id === currentUserId && !editMode && (
                <Button variant="outline" onClick={() => setEditMode(true)}>
                  Edit
                </Button>
              )}
              {selectedSession.creator_id === currentUserId && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="destructive">
                      <Trash2 className="size-4" />
                      Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete session?</AlertDialogTitle>
                      <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel className="rounded-lg border border-zinc-700 px-3 py-2 text-sm">Cancel</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={onDelete}
                        className="rounded-lg bg-red-500 px-3 py-2 text-sm text-white"
                      >
                        Delete
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex items-center justify-between">
          <p className="text-sm text-zinc-400">{label}</p>
          <Icon className="size-4 text-zinc-500" />
        </div>
        <p className="mt-3 text-2xl font-semibold text-zinc-100">{value}</p>
      </CardContent>
    </Card>
  );
}

function SmallCalendar({
  monthDays,
  currentMonth,
  sessions,
  selectedDate,
  onSelect,
}: {
  monthDays: Date[];
  currentMonth: Date;
  sessions: SessionWithMeta[];
  selectedDate: Date;
  onSelect: (value: Date) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mini calendar</CardTitle>
        <CardDescription>{format(currentMonth, "MMMM yyyy")}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-7 gap-1">
          {monthDays.map((day) => {
            const count = sessions.filter((s) => isSameCalendarDay(s.session_date, day)).length;
            return (
              <button
                key={day.toISOString()}
                onClick={() => onSelect(day)}
                className={cn(
                  "relative rounded-lg px-1 py-2 text-center text-xs",
                  isSameMonth(day, currentMonth) ? "text-zinc-200" : "text-zinc-600",
                  isSameCalendarDay(format(day, "yyyy-MM-dd"), selectedDate) && "bg-blue-500/20 text-blue-200",
                )}
              >
                {format(day, "d")}
                {!!count && <span className="absolute bottom-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-blue-400" />}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

function EmptyState({
  message = "No sessions planned.",
  subMessage = "Create a session to get started.",
}: {
  message?: string;
  subMessage?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/10 bg-zinc-900/40 p-8 text-center">
      <StickyNote className="size-7 text-zinc-500" />
      <p className="mt-3 text-sm text-zinc-300">{message}</p>
      <p className="mt-1 text-xs text-zinc-500">{subMessage}</p>
    </div>
  );
}

function TimeSlider({
  value,
  minMinutes,
  maxMinutes,
  onChange,
}: {
  value: string;
  minMinutes: number;
  maxMinutes: number;
  onChange: (value: string) => void;
}) {
  const parsed = timeToMinutes(value);
  const boundedMax = Math.max(minMinutes, maxMinutes);
  const boundedValue = Math.min(Math.max(parsed, minMinutes), boundedMax);

  return (
    <div className="space-y-2 rounded-xl border border-white/10 bg-zinc-900/70 p-2.5">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-zinc-200">{minutesToTime(boundedValue)}</p>
        <p className="text-[11px] text-zinc-500">15m steps</p>
      </div>
      <input
        type="range"
        min={minMinutes}
        max={boundedMax}
        step={15}
        value={boundedValue}
        onChange={(event) => onChange(minutesToTime(Number(event.target.value)))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-zinc-700 accent-blue-500"
      />
    </div>
  );
}

function DatePickerPanel({
  month,
  selectedDate,
  onMonthChange,
  onSelectDate,
}: {
  month: Date;
  selectedDate: string;
  onMonthChange: (value: Date) => void;
  onSelectDate: (value: string) => void;
}) {
  const monthDays = buildMonthMatrix(month);

  return (
    <div className="mx-auto w-full max-w-[22rem] sm:max-w-[26rem]">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-zinc-200">{format(month, "MMMM yyyy")}</p>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" type="button" onClick={() => onMonthChange(addMonths(month, -1))}>
            <ChevronLeft className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" type="button" onClick={() => onMonthChange(addMonths(month, 1))}>
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-[11px] text-zinc-500 sm:text-xs">
        {["M", "T", "W", "T", "F", "S", "S"].map((day) => (
          <span key={day} className="py-1">
            {day}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {monthDays.map((day) => {
          const active = isSameCalendarDay(selectedDate, day);
          return (
            <button
              key={day.toISOString()}
              type="button"
              onClick={() => onSelectDate(format(day, "yyyy-MM-dd"))}
              className={cn(
                "h-8 rounded-md text-xs transition sm:h-10 sm:text-sm",
                isSameMonth(day, month) ? "text-zinc-200" : "text-zinc-600",
                active && "bg-blue-500 text-white",
              )}
            >
              {format(day, "d")}
            </button>
          );
        })}
      </div>
    </div>
  );
}

