import { invalidateScheduleData } from "./schedule";
import useOvertimeApproval from "./useOvertimeApproval";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, post, put, query } from "./client";
import { startOfWeek, toDateParam, toOrganizationInstant } from "../lib/format";

const asOrganizationInstant = (value) => value ? toOrganizationInstant(value) : null;

export const useSwapRequests = () => useQuery({ queryKey: ["operations", "swaps"], queryFn: () => get("/Operations/swaps") });
export function useCreateSwapRequest() { const client = useQueryClient(); return useMutation({ mutationFn: (value) => post("/Operations/swaps", value), onSuccess: () => client.invalidateQueries({ queryKey: ["operations"] }) }); }
export function useReviewSwapRequest() { const submit = useOvertimeApproval(); const client = useQueryClient(); return useMutation({ mutationFn: ({ id, ...value }) => submit(put, `/Operations/swaps/${id}/review`, value), onSuccess: () => { client.invalidateQueries({ queryKey: ["operations"] }); invalidateScheduleData(client); } }); }
export function useAttendance(weekStart, options = {}) { const week = toDateParam(weekStart ?? startOfWeek()); return useQuery({ queryKey: ["operations", "attendance", week], queryFn: () => get(`/Operations/attendance${query({ weekStart: week })}`), ...options }); }
export function useSaveAttendance() { const client = useQueryClient(); return useMutation({ mutationFn: (value) => put(`/Operations/attendance/${value.shiftId}`, { ...value, clockIn: asOrganizationInstant(value.clockIn), clockOut: asOrganizationInstant(value.clockOut) }), onSuccess: () => client.invalidateQueries({ queryKey: ["operations", "attendance"] }) }); }
export const useAuditLog = (options = {}) => useQuery({ queryKey: ["operations", "audit"], queryFn: () => get("/Operations/audit?take=100"), ...options });
