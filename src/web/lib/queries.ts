import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import type { Device, Me, OffPeriod, Plan, ReminderLog, Routine, Session, Stats, Today } from "./types";

export const keys = {
  me: ["me"] as const,
  today: ["today"] as const,
  routines: ["routines"] as const,
  sessions: ["sessions"] as const,
  plan: ["plan"] as const,
  devices: ["devices"] as const,
  off: ["off"] as const,
  stats: ["stats"] as const,
  reminders: ["reminders"] as const,
};

export const useMe = () => useQuery({ queryKey: keys.me, queryFn: () => api<Me>("/me") });
export const useToday = () => useQuery({ queryKey: keys.today, queryFn: () => api<Today>("/today") });
export const useRoutines = () => useQuery({ queryKey: keys.routines, queryFn: () => api<Routine[]>("/routines") });
export const useSessions = () => useQuery({ queryKey: keys.sessions, queryFn: () => api<Session[]>("/sessions") });
export const usePlan = () =>
  useQuery({ queryKey: keys.plan, queryFn: async () => (await api<{ plan: Plan | null }>("/plan")).plan });
export const useDevices = () =>
  useQuery({ queryKey: keys.devices, queryFn: () => api<Device[]>("/push/subscriptions") });
export const useOff = () =>
  useQuery({ queryKey: keys.off, queryFn: async () => (await api<{ period: OffPeriod | null }>("/off")).period });
export const useStats = (days: number) =>
  // Switching 28 ↔ 90 days keeps the old rows on screen until the new ones arrive.
  useQuery({ queryKey: [...keys.stats, days], queryFn: () => api<Stats>(`/stats?days=${days}`), placeholderData: keepPreviousData });
export const useReminderLog = () =>
  useQuery({ queryKey: keys.reminders, queryFn: () => api<ReminderLog[]>("/push/log") });
