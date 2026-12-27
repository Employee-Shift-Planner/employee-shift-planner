import WeeklyHoursPreview from "./WeeklyHoursPreview";
import useUnsavedChanges from "../../lib/useUnsavedChanges";
import { useConfirm } from "../ui/ConfirmProvider";
import { useMemo, useState } from "react";
import {
  useCancelShift,
  useCreateShift,
  useShiftCandidates,
  useUpdateShift,
} from "../../api/schedule";
import Modal from "../ui/Modal";
import Button from "../ui/Button";
import StateMessage from "../ui/StateMessage";
import { toOrganizationDateTimeInput } from "../../lib/format";
import { usePositions } from "../../api/employees";
import "./ShiftManagerDialog.css";

const toLocalInput = toOrganizationDateTimeInput;
const BREAK_OPTIONS = [0, 15, 30, 45, 60, 90, 120];

const initialDraft = (shift) => ({
  id: shift.id,
  isWorkingDayOff: !!shift.isWorkingDayOff,
  employeeId: shift.employeeId,
  role: shift.role ?? "",
  startTime: toLocalInput(shift.startTime),
  endTime: toLocalInput(shift.endTime),
  requiredSkill: shift.requiredSkill ?? "",
  notes: shift.notes ?? "",
  breakMinutes: shift.breakMinutes ?? 0,
  assignedColor: shift.assignedColor ?? null,
  status: true,
});

const moveOneWeek = (value) => {
  const date = new Date(value);
  date.setDate(date.getDate() + 7);
  return toLocalInput(date);
};

export default function ShiftManagerDialog({ shift, weekStart, onClose }) {
  const confirm = useConfirm();
  const [draft, setDraft] = useState(() => initialDraft(shift));
  const dirty = JSON.stringify(draft) !== JSON.stringify(initialDraft(shift));
  const markSaved = useUnsavedChanges(dirty);
  const close = async () => {
    if (dirty && !(await confirm("Discard your unsaved shift changes?", "Discard changes", "Keep editing"))) return;
    markSaved();
    onClose();
  };
  const [message, setMessage] = useState("");
  const updateShift = useUpdateShift();
  const cancelShift = useCancelShift();
  const copyShift = useCreateShift();
  const positions = usePositions();
  const validWindow = Boolean(draft.startTime && draft.endTime && new Date(draft.endTime) > new Date(draft.startTime));
  const candidates = useShiftCandidates({
    start: draft.startTime,
    end: draft.endTime,
    role: draft.role,
    excludeShiftId: shift.id,
    requiredSkill: draft.requiredSkill,
    breakMinutes: draft.breakMinutes,
    isWorkingDayOff: draft.isWorkingDayOff,
  });
  const candidate = candidates.data?.find(item => item.employeeId === draft.employeeId);
  const busy = updateShift.isPending || cancelShift.isPending || copyShift.isPending;

  const employeeOptions = useMemo(() => {
    const options = candidates.data ?? [];
    return options.some((candidate) => candidate.employeeId === draft.employeeId)
      ? options
      : [{ employeeId: draft.employeeId, fullName: shift.employeeName, status: "Current assignment" }, ...options];
  }, [candidates.data, draft.employeeId, shift.employeeName]);
  const roleOptions = useMemo(() => {
    const values = (positions.data ?? []).filter(position => position.isActive).map(position => position.title);
    return draft.role && !values.includes(draft.role) ? [draft.role, ...values] : values;
  }, [positions.data, draft.role]);
  const breakOptions = BREAK_OPTIONS.includes(Number(draft.breakMinutes)) ? BREAK_OPTIONS : [Number(draft.breakMinutes), ...BREAK_OPTIONS].sort((a, b) => a - b);

  const update = (field) => (event) => {
    setDraft((current) => ({ ...current, [field]: event.target.value }));
    setMessage("");
  };

  const save = (event) => {
    event.preventDefault();
    updateShift.mutate(
      { ...draft, breakMinutes: Number(draft.breakMinutes) },
      { onSuccess: () => { markSaved(); onClose(); } }
    );
  };

  const copyToNextWeek = () => {
    copyShift.mutate({
      ...draft,
      id: undefined,
      startTime: moveOneWeek(draft.startTime),
      endTime: moveOneWeek(draft.endTime),
      breakMinutes: Number(draft.breakMinutes),
    }, { onSuccess: () => setMessage("Shift copied to the same time next week.") });
  };

  const cancel = async () => {
    if (!(await confirm("Cancel this shift? It will be removed from the schedule.", "Cancel shift"))) return;
    cancelShift.mutate(shift.id, { onSuccess: () => { markSaved(); onClose(); } });
  };

  const error = updateShift.error ?? copyShift.error ?? cancelShift.error;

  return (
    <Modal className="shift-dialog" busy={busy} onClose={close} aria-labelledby="shift-dialog-title">
        <div className="shift-dialog-heading">
          <div>
            <h2 id="shift-dialog-title">Manage shift</h2>
            <p>Edit the details, change the assigned employee, or manage this shift.</p>
            <span className={`shift-publication-badge ${shift.isPublished ? "published" : "draft"}`}>
              {shift.isPublished ? "Published" : "Draft"}
            </span>
          </div>
          <button className="shift-dialog-close" type="button" onClick={close} disabled={busy} aria-label="Close shift details">×</button>
        </div>

        <form onSubmit={save}>
          <div className="shift-dialog-grid">
            <label>Role<select value={draft.role} onChange={update("role")}><option value="">Select position</option>{roleOptions.map(role => <option key={role}>{role}</option>)}</select></label>
            <label>
              Assigned employee
              <select autoFocus={Boolean(shift.focusAssignment)} value={draft.employeeId} onChange={update("employeeId")} disabled={candidates.isPending}>
                {employeeOptions.map((candidate) => (
                  <option
                    key={candidate.employeeId}
                    value={candidate.employeeId}
                    disabled={candidate.status !== "Available" && candidate.employeeId !== draft.employeeId}
                  >
                    {candidate.fullName ?? candidate.name} — {candidate.status}
                  </option>
                ))}
              </select>
            </label>
            <label>Starts<input required type="datetime-local" value={draft.startTime} onChange={update("startTime")} /></label>
            <label>Ends<input required type="datetime-local" value={draft.endTime} onChange={update("endTime")} /></label>
            <label>Required skill<input maxLength="200" value={draft.requiredSkill} onChange={update("requiredSkill")} /></label>
            <label>Break<select value={draft.breakMinutes} onChange={update("breakMinutes")}>{breakOptions.map(minutes => <option key={minutes} value={minutes}>{minutes ? `${minutes} minutes` : "No break"}</option>)}</select></label>
            <label className="working-day-off"><input type="checkbox" checked={draft.isWorkingDayOff} onChange={e => setDraft({ ...draft, isWorkingDayOff: e.target.checked })} />WHOFF · Working on a day off</label>
            <label className="shift-dialog-notes">Notes<textarea rows="3" value={draft.notes} onChange={update("notes")} /></label>
          </div>

          <WeeklyHoursPreview weekStart={weekStart} draft={draft} original={shift} valid={validWindow}
            employees={[candidate ?? { employeeId: draft.employeeId, fullName: shift.employeeName }]} />
          {!validWindow ? <StateMessage tone="error" title="Check the shift times" detail="The end time must be after the start time." /> : null}
          {candidate?.status === "Available" && candidate.detail && (
            <p className="overtime-preview" role="status">Overtime warning · {candidate.detail}</p>
          )}
          {candidates.isError ? <StateMessage tone="error" title="Could not check employee availability" detail={candidates.error?.message} /> : null}
          {error ? <StateMessage tone="error" title="Could not manage shift" detail={error.message} /> : null}
          {message ? <p className="shift-dialog-success" role="status">{message}</p> : null}

          <div className="shift-dialog-actions">
            <Button tone="gray" onClick={cancel} disabled={busy}>Cancel shift</Button>
            <Button tone="gray" onClick={copyToNextWeek} disabled={busy || !validWindow}>
              {copyShift.isPending ? "Copying…" : "Copy to next week"}
            </Button>
            <Button type="submit" disabled={busy || !validWindow || !draft.employeeId}>
              {updateShift.isPending ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
    </Modal>
  );
}
