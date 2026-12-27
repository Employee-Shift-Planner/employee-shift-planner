import { useMemo } from "react";
import { useWeekShifts } from "../../api/schedule";
import { duration, paidMinutes, weekBounds, weeklyMinutes } from "../../lib/weeklyHours";
import { toDateParam } from "../../lib/format";
import "./WeeklyHoursPreview.css";

export default function WeeklyHoursPreview({ weekStart, draft, original, employees, valid }) {
  const week = useWeekShifts(weekStart);
  const bounds = useMemo(() => weekBounds(weekStart), [weekStart]);
  const totals = useMemo(() => weeklyMinutes(week.data ?? [], bounds), [week.data, bounds]);
  if (!employees.length) return null;
  if (!week.data) return <p>{week.isError ? "Weekly hours unavailable." : "Loading weekly hours…"}</p>;
  const added = valid ? paidMinutes(draft, bounds) : 0;
  const removed = original ? paidMinutes(original, bounds) : 0;
  const affected = [...employees];
  if (original && original.employeeId !== draft.employeeId) {
    affected.push({ employeeId: original.employeeId, fullName: original.employeeName });
  }
  return <section className="hours-preview" aria-live="polite">
    <strong>Weekly paid hours · {toDateParam(weekStart)}</strong>
    {affected.map(employee => {
      const id = employee.employeeId;
      const current = totals.get(id) ?? 0;
      const projected = current - (original?.employeeId === id ? removed : 0)
        + (!original || draft.employeeId === id ? added : 0);
      return <div key={id}>
        <span>{employee.fullName || employee.name || id}</span>
        <span>{duration(current)} → <b>{valid ? duration(projected) : "—"}</b></span>
      </div>;
    })}
    <small>Current → Proposed, excluding unpaid breaks</small>
  </section>;
}
