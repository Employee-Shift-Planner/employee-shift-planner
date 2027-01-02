import WeeklyHoursPreview from "../components/schedule/WeeklyHoursPreview";
import { useConfirm } from "../components/ui/ConfirmProvider";
import { useWorkWeekStartDay } from "../api/organization";
import useUnsavedChanges from "../lib/useUnsavedChanges";
import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Modal from "../components/ui/Modal";
import Shell from "../components/layout/Shell";
import Button from "../components/ui/Button";
import ShiftDetailsCard from "../components/schedule/ShiftDetailsCard";
import AssignEmployees from "../components/schedule/AssignEmployees";
import ConflictBanner from "../components/schedule/ConflictBanner";
import ShiftTemplateTools from "../components/schedule/ShiftTemplateTools";
import { useCreateShifts, useShiftCandidates } from "../api/schedule";
import { useHolidays } from "../api/holidays";
import StateMessage from "../components/ui/StateMessage";
import { formatShiftRangeLong, startOfWeek, toDateParam, toOrganizationInstant } from "../lib/format";
import { fromDateParam } from "../utils/week";
import "./CreateShiftPage.css";

export default function CreateShiftPage() {
  const workWeekStartDay = useWorkWeekStartDay();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedWeek = useMemo(() => {
    const requested = fromDateParam(searchParams.get("week"));
    return startOfWeek(requested ?? new Date(), workWeekStartDay);
  }, [searchParams, workWeekStartDay]);
  const schedulePath = `/schedule?week=${toDateParam(selectedWeek)}`;
  const backToSchedule = () => navigate(schedulePath);
  return (
    <Shell active="Schedule" title="Create shift"
      copy={`Planning for the week of ${toDateParam(selectedWeek)}. Assign employees and resolve conflicts before publishing.`}>
      <ShiftCreator selectedWeek={selectedWeek} onClose={backToSchedule} />
    </Shell>
  );
}

export function ShiftCreator({ selectedWeek, slot, onClose }) {
  const confirm = useConfirm();
  const initial = useMemo(() => {
    const day = new Date(selectedWeek);
    day.setDate(day.getDate() + (slot?.day ?? 0));
    const hour = slot?.hour ?? 8;
    const local = (hours) => {
      const date = new Date(day);
      date.setDate(date.getDate() + Math.floor(hours / 24));
      return `${toDateParam(date)}T${String(hours % 24).padStart(2, "0")}:00`;
    };
    return { isWorkingDayOff: false, startTime: local(hour), endTime: local(hour + 4), notes: "", breakMinutes: 0 };
  }, [selectedWeek, slot]);
  const [draft, setDraft] = useState(initial);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [employeeIds, setEmployeeIds] = useState(() => slot?.employeeId ? [slot.employeeId] : []);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial) ||
    (slot?.employeeId ? employeeIds.length !== 1 || employeeIds[0] !== slot.employeeId : employeeIds.length > 0);
  const markSaved = useUnsavedChanges(dirty);
  const cancel = async () => {
    if (slot && dirty && !(await confirm("Discard this unsaved shift?", "Discard changes", "Keep editing"))) return;
    onClose();
  };
  const candidates = useShiftCandidates({ start: draft.startTime, end: draft.endTime, isWorkingDayOff: draft.isWorkingDayOff, breakMinutes: draft.breakMinutes });
  const create = useCreateShifts();
  const shiftDate = draft.startTime?.slice(0, 10);
  const holidays = useHolidays(shiftDate, shiftDate);
  const dayHoliday = holidays.data?.[0];
  const validWindow = Boolean(draft.startTime && draft.endTime && new Date(draft.endTime) > new Date(draft.startTime));
  const validBreak = Number(draft.breakMinutes) >= 0 && Number(draft.breakMinutes) <= 240;
  const selected = (candidates.data ?? []).filter(candidate => employeeIds.includes(candidate.employeeId) && candidate.status === "Available");
  const preview = <WeeklyHoursPreview weekStart={selectedWeek} draft={draft} valid={validWindow && validBreak}
    employees={employeeIds.map(employeeId => candidates.data?.find(employee => employee.employeeId === employeeId) ?? { employeeId })} />;
  const validSelection = selected.length > 0 && selected.length === employeeIds.length;
  const canSubmit = Boolean(validSelection && validWindow && validBreak && dayHoliday?.schedulingPolicy !== "Closed" && !candidates.isFetching && !candidates.isError && !create.isPending);
  const disabledReason = !validWindow ? "Choose an end time after the start time." : !validBreak ? "Breaks must be between 0 and 240 minutes." : dayHoliday?.schedulingPolicy === "Closed" ? "Scheduling is closed on this holiday." : candidates.isFetching ? "Checking employee eligibility…" : candidates.isError ? "Employee eligibility could not be checked." : !validSelection ? "Select available employees to continue." : "Review the shift, then save it as a draft.";
  const update = (field, value) => { setDraft((current) => ({ ...current, [field]: value })); };
  const applyTemplate = (template) => { setDraft((current) => ({ ...current, ...template })); setEmployeeIds([]); };
  const submit = () => {
    if (!canSubmit) return;
    create.mutate(employeeIds.map(employeeId => ({ ...draft, isPublished: false, employeeId, breakMinutes: Number(draft.breakMinutes), status: true, assignedColor: null })), { onSuccess: () => { markSaved(); onClose(); } });
  };
  const conflict = candidates.data?.find((candidate) => (!slot || employeeIds.includes(candidate.employeeId)) && candidate.status !== "Available");

  const actions = (
    <div className="create-submit-bar">
      <p id="create-disabled-reason">
        {conflict && slot && validWindow ? "Deselect unavailable employees or adjust the hours." : disabledReason}
      </p>
      <div className="end">
        <Button tone="gray" disabled={create.isPending} onClick={cancel}>Cancel</Button>
        <Button disabled={!canSubmit} aria-describedby="create-disabled-reason" onClick={() => setReviewOpen(true)}>Review shift</Button>
      </div>
    </div>
  );
  const content = (
    <>
      {!slot && <p className="create-flow">1. Shift details → 2. Eligible employees → 3. Review and save draft</p>}
      {reviewOpen ? <Modal onClose={() => setReviewOpen(false)} busy={create.isPending} aria-labelledby="create-review-title">
        <h2 id="create-review-title">Review shift</h2>
        <p><strong>{selected.length} employee{selected.length === 1 ? "" : "s"}</strong><br />{selected.map(employee => employee.fullName || employee.name).join(", ")}</p>
        <p>{draft.startTime.slice(0, 10)} · {formatShiftRangeLong(toOrganizationInstant(draft.startTime), toOrganizationInstant(draft.endTime))}<br />Ends {draft.endTime.slice(0, 10)} · {draft.breakMinutes} minute break</p>
        {draft.isWorkingDayOff && <p><strong>WHOFF · Working on a day off</strong> (all selected employees)</p>}
        {draft.notes ? <p>{draft.notes}</p> : null}
        {preview}
        <p>A separate draft shift will be created for each selected employee. Employees will see it when you publish the week.</p>
        {create.isError ? <StateMessage tone="error" title="Could not save draft" detail={create.error?.message} /> : null}
        <div className="modal-actions"><Button tone="gray" disabled={create.isPending} onClick={() => setReviewOpen(false)}>Back to editing</Button><Button disabled={!canSubmit} onClick={submit}>{create.isPending ? "Saving…" : "Save draft"}</Button></div>
      </Modal> : null}
      {!slot && <ShiftTemplateTools shift={draft} weekStart={selectedWeek} onApply={applyTemplate} />}
      <div className="create">
        <ShiftDetailsCard shift={draft} onChange={update} />
        <div>
          {candidates.isPending ? <StateMessage title="Checking availability…" /> : candidates.isError ? <StateMessage tone="error" title="Could not check candidates" detail={candidates.error?.message} /> : <AssignEmployees candidates={candidates.data ?? []} selectedIds={employeeIds} disabled={create.isPending || candidates.isFetching} onSelect={id => setEmployeeIds(ids => ids.includes(id) ? ids.filter(value => value !== id) : [...ids, id])} />}
          {preview}
          {conflict ? <ConflictBanner title="Some employees cannot take this shift" detail={conflict.detail ?? conflict.status} /> : null}
          {dayHoliday ? <StateMessage tone={dayHoliday.schedulingPolicy === "Closed" ? "error" : undefined} title={`${dayHoliday.name} · ${dayHoliday.schedulingPolicy}`} detail={dayHoliday.schedulingPolicy === "Closed" ? "Scheduling is closed on this date." : "This shift falls on a configured holiday; review staffing and pay rules before assigning it."} /> : null}
          {!validWindow ? <StateMessage tone="error" title="Check the shift times" detail="The end time must be after the start time." /> : null}
          {create.isError ? <StateMessage tone="error" title="Could not create shift" detail={create.error?.message} /> : null}
          {!slot && actions}
        </div>
      </div>
    </>
  );
  if (!slot) return content;
  return (
    <Modal className="calendar-create" onClose={cancel} busy={create.isPending} aria-labelledby="calendar-create-title">
      <div className="calendar-create-heading">
        <h2 id="calendar-create-title">Create shift</h2>
        {validWindow && <span className="shift-summary">
          {new Date(draft.startTime).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" })}
          {" · "}{formatShiftRangeLong(toOrganizationInstant(draft.startTime), toOrganizationInstant(draft.endTime))}
          {shiftDate !== draft.endTime.slice(0, 10) && ` · Ends ${draft.endTime.slice(0, 10)}`}
        </span>}
        <Button tone="gray" aria-label="Close shift creator" onClick={cancel} disabled={create.isPending}>×</Button>
      </div>
      {content}
      {actions}
    </Modal>
  );
}
