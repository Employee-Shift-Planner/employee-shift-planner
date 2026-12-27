import { toDateParam, toOrganizationInstant } from "./format";

export function weekBounds(weekStart) {
  const next = new Date(weekStart);
  next.setDate(next.getDate() + 7);
  return [weekStart, next].map(day => Date.parse(toOrganizationInstant(`${toDateParam(day)}T00:00`)));
}

export function paidMinutes(shift, [start, end]) {
  if (!shift.startTime || !shift.endTime || shift.status === false || shift.deletedAt) return 0;
  const from = Date.parse(toOrganizationInstant(shift.startTime));
  // Match the scheduling service by deducting the break once at the end.
  const until = Date.parse(toOrganizationInstant(shift.endTime)) - Number(shift.breakMinutes || 0) * 60000;
  return Math.max(0, Math.round((Math.min(end, until) - Math.max(start, from)) / 60000));
}

export function weeklyMinutes(shifts, bounds) {
  const totals = new Map();
  for (const shift of shifts) {
    totals.set(shift.employeeId, (totals.get(shift.employeeId) || 0) + paidMinutes(shift, bounds));
  }
  return totals;
}

export function duration(minutes = 0) {
  const remainder = minutes % 60;
  return `${Math.floor(minutes / 60)}h${remainder ? ` ${remainder}m` : ""}`;
}
