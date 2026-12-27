import { duration, weekBounds, weeklyMinutes } from "../../lib/weeklyHours";
import tabKeyboard from "../../lib/tabKeyboard";
import { useEffect, useMemo, useState } from "react";
import Button from "../ui/Button";
import StateMessage from "../ui/StateMessage";
import { useCancelShift, useCreateShift, useShiftCandidates, useUpdateShift } from "../../api/schedule";
import { formatClock, formatShiftRange, toDateParam, toOrganizationDateTimeInput, toOrganizationInstant } from "../../lib/format";
import "./ScheduleBuilder.css";

const VIEWS = ["Employee", "Position", "Coverage"];
const dayIndex = (value, weekStart) => {
  const date = toOrganizationDateTimeInput(value).slice(0, 10);
  return (Date.parse(date) - Date.parse(toDateParam(weekStart))) / 86400000;
};

export default function ScheduleBuilder({ shifts, employees, requirements, weekStart, days, onOpenShift, onCreate, timeOff = [] }) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState("Employee");
  const [selected, setSelected] = useState([]);
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [positionFilter, setPositionFilter] = useState("");
  const [bulk, setBulk] = useState({ role:"", requiredSkill:"", breakMinutes:"" });
  const [fillEmployee, setFillEmployee] = useState("");
  const [undo, setUndo] = useState(null);
  const [message, setMessage] = useState("");
  const update = useUpdateShift();
  const create = useCreateShift();
  const cancel = useCancelShift();
  const busy = update.isPending || create.isPending || cancel.isPending;

  const employeeById = useMemo(() => Object.fromEntries(employees.map(x => [x.employeeId, x])), [employees]);
  const totals = useMemo(() => weeklyMinutes(shifts, weekBounds(weekStart)), [shifts, weekStart]);
  const departments = useMemo(() => [...new Set(shifts.map(x => x.role).filter(Boolean))].sort(), [shifts]);
  const positions = useMemo(() => [...new Set([...employees.map(x => x.positionTitle), ...shifts.map(x => x.role), ...requirements.map(x => x.positionTitle)].filter(Boolean))].sort(), [employees, shifts, requirements]);
  const filteredEmployees = useMemo(() => employees.filter(employee =>
    (!employeeFilter || employee.fullName.toLowerCase().includes(employeeFilter.toLowerCase())) &&
    (!positionFilter || view !== "Employee" || employee.positionTitle === positionFilter)), [employees, employeeFilter, positionFilter, view]);
  const filteredShifts = useMemo(() => shifts.filter(shift =>
    (!departmentFilter || shift.role === departmentFilter) &&
    (!positionFilter || view === "Employee" || (shift.role?.trim() || employeeById[shift.employeeId]?.positionTitle) === positionFilter) &&
    filteredEmployees.some(employee => employee.employeeId === shift.employeeId)), [shifts, filteredEmployees, departmentFilter, positionFilter, view, employeeById]);
  const visibleTimeOff = timeOff.filter(item => ["Pending", "Approved"].includes(item.status) && filteredEmployees.some(employee => employee.employeeId === item.employeeId));
  const filterCount = [employeeFilter, departmentFilter, positionFilter].filter(Boolean).length;
  const clearFilters = () => { setEmployeeFilter(""); setDepartmentFilter(""); setPositionFilter(""); };
  const chosen = filteredShifts.filter(x => selected.includes(x.id));
  const fillShift = chosen.length === 1 ? chosen[0] : null;
  const fillCandidates = useShiftCandidates({ start:fillShift?.startTime, end:fillShift?.endTime, role:fillShift?.role,
    requiredSkill:fillShift?.requiredSkill, breakMinutes:fillShift?.breakMinutes, excludeShiftId:fillShift?.id });
  const toggle = id => setSelected(value => value.includes(id) ? value.filter(x => x !== id) : [...value, id]);

  const saveMany = async (next, success, undoValue = chosen) => {
    setMessage("");
    try {
      for (const shift of next) await update.mutateAsync(shift);
      setUndo(undoValue.length ? { type:"restore", shifts:undoValue.map(x => ({ ...x })) } : null);
      setSelected([]);
      setMessage(success);
    } catch { /* mutation error is rendered below and selection stays intact */ }
  };
  const reassign = (shift, employeeId) => employeeId !== shift.employeeId && saveMany([{ ...shift, employeeId, isWorkingDayOff: false }], `Reassigned ${shift.role || "shift"}.`, [shift]);
  const applyBulk = () => {
    if (!chosen.length) return;
    const next = chosen.map(shift => ({ ...shift,
      role:bulk.role || shift.role,
      requiredSkill:bulk.requiredSkill || shift.requiredSkill,
      breakMinutes:bulk.breakMinutes === "" ? shift.breakMinutes : Number(bulk.breakMinutes),
    }));
    saveMany(next, `Updated ${next.length} shift${next.length === 1 ? "" : "s"}.`);
  };
  const duplicate = async () => {
    setMessage("");
    try {
      const copies = [];
      for (const shift of chosen) copies.push(await create.mutateAsync({ ...shift, id:0, isPublished:false }));
      setUndo({ type:"delete", ids:copies.map(x => x.id) });
      setSelected([]); setMessage(`Duplicated ${chosen.length} shift${chosen.length === 1 ? "" : "s"}.`);
    } catch { /* mutation error is rendered below */ }
  };
  const undoLast = async () => {
    if (!undo) return;
    const operation = undo; setUndo(null);
    if (operation.type === "delete") {
      try { for (const id of operation.ids) await cancel.mutateAsync(id); setMessage("Duplicated shifts were removed."); }
      catch { setUndo(operation); }
      return;
    }
    await saveMany(operation.shifts, "Last schedule change was undone.", []);
  };
  const fill = () => chosen.length === 1 && fillEmployee && reassign(chosen[0], fillEmployee);

  return <section className="schedule-builder">
    <div className="schedule-toolbar card">
      <div className="view-tabs" role="tablist" aria-label="Schedule views">{VIEWS.map((item, index) => <button key={item} id={`view-tab-${item}`} role="tab" aria-controls="schedule-view-panel" tabIndex={view === item ? 0 : -1} aria-selected={view === item} onKeyDown={event => tabKeyboard(event, index, VIEWS.length, next => setView(VIEWS[next]))} onClick={() => setView(item)}>{item} view</button>)}</div>
      <Button tone="gray" className="mobile-filter-toggle" aria-expanded={filtersOpen} aria-controls="schedule-filter-fields" onClick={() => setFiltersOpen(value => !value)}>Filters{filterCount ? ` (${filterCount})` : ""}</Button>
      <div id="schedule-filter-fields" className={`schedule-filters${filtersOpen ? " open" : ""}`}>
        <label>Employee<input value={employeeFilter} onChange={e => setEmployeeFilter(e.target.value)} placeholder="Search employees" /></label>
        <label>Department<select value={departmentFilter} onChange={e => setDepartmentFilter(e.target.value)}><option value="">All departments</option>{departments.map(x => <option key={x}>{x}</option>)}</select></label>
        <label>Position<select value={positionFilter} onChange={e => setPositionFilter(e.target.value)}><option value="">All positions</option>{positions.map(x => <option key={x}>{x}</option>)}</select></label>
        {filterCount ? <button type="button" className="clear-filters" onClick={clearFilters}>Clear filters</button> : null}
      </div>
    </div>

    {selected.length ? <div className="bulk-toolbar card" role="region" aria-label="Bulk shift actions">
      <b>{selected.length} selected</b>
      <label>Department / role<input aria-label="Bulk department or role" value={bulk.role} onChange={e => setBulk(x => ({ ...x, role:e.target.value }))} placeholder="Department/role" /></label>
      <label>Required skill<input aria-label="Bulk required skill" value={bulk.requiredSkill} onChange={e => setBulk(x => ({ ...x, requiredSkill:e.target.value }))} placeholder="Required skill" /></label>
      <label>Break minutes<input aria-label="Bulk break minutes" type="number" min="0" max="240" value={bulk.breakMinutes} onChange={e => setBulk(x => ({ ...x, breakMinutes:e.target.value }))} placeholder="Break min" /></label>
      <Button disabled={busy} onClick={applyBulk}>{update.isPending ? "Saving…" : "Apply bulk edit"}</Button>
      <Button tone="gray" disabled={busy} onClick={duplicate}>{create.isPending ? "Duplicating…" : "Duplicate"}</Button>
      <select aria-label="Fill or reassign employee" value={fillEmployee} disabled={!fillShift || fillCandidates.isPending} onChange={e => setFillEmployee(e.target.value)}><option value="">{fillCandidates.isPending ? "Checking eligibility…" : "Choose eligible employee"}</option>{(fillCandidates.data ?? []).filter(x => x.status === "Available" && x.employeeId !== fillShift?.employeeId).map(x => <option value={x.employeeId} key={x.employeeId}>{x.fullName}</option>)}</select>
      <Button tone="success" disabled={busy || !fillShift || !fillEmployee} onClick={fill}>Reassign selected shift</Button>
      <button className="clear-selection" onClick={() => setSelected([])}>Clear</button>
    </div> : null}
    {undo ? <div className="undo-bar" role="status"><span>{message || "Schedule updated."}</span><Button tone="gray" disabled={busy} onClick={undoLast}>Undo</Button></div> : message ? <div className="undo-bar" role="status">{message}</div> : null}
    {(update.isError || create.isError || cancel.isError) ? <StateMessage tone="error" title="Schedule change was not saved" detail={(update.error ?? create.error ?? cancel.error)?.message} /> : null}

    <div id="schedule-view-panel" role="tabpanel" aria-labelledby={`view-tab-${view}`} tabIndex={0}>
    {view === "Employee" ? <EmployeeView totals={totals} onCreate={onCreate} timeOff={visibleTimeOff} employees={filteredEmployees} shifts={filteredShifts} days={days} weekStart={weekStart} selected={selected} toggle={toggle} open={onOpenShift} reassign={reassign} busy={busy} /> : null}
    {view !== "Employee" && visibleTimeOff.length ? <section className="card"><h2>Time off this week</h2>{visibleTimeOff.map(item => <p key={item.id}>{item.employeeName} · {item.type} · {item.status} · {item.startDate} – {item.endDate}</p>)}</section> : null}
    {view === "Position" ? <PositionView totals={totals} shifts={filteredShifts} selected={selected} toggle={toggle} open={onOpenShift} /> : null}
    {view === "Coverage" ? <CoverageView onCreate={onCreate} shifts={filteredShifts} requirements={requirements} employees={employeeById} weekStart={weekStart} days={days} positionFilter={positionFilter} /> : null}
    </div>
  </section>;
}

function ShiftCell({ employeeSummary, shift, selected, toggle, open }) {
  return <div className={`planner-shift${selected ? " selected" : ""}`} draggable onDragStart={event => event.dataTransfer.setData("text/shift-id", String(shift.id))}>
    <input type="checkbox" checked={selected} onChange={() => toggle(shift.id)} aria-label={`Select ${shift.employeeName} ${formatShiftRange(shift.startTime, shift.endTime)}`} />
    <button onClick={() => open(shift)}>{employeeSummary && <span>{employeeSummary}</span>}<b>{shift.isWorkingDayOff && <span className="whoff">WHOFF </span>}{formatShiftRange(shift.startTime, shift.endTime)}</b><span>{shift.role || "Shift"}</span></button>
    <button className="shift-reassign" onClick={() => open({ ...shift, focusAssignment: true })} aria-label={`Reassign shift for ${shift.employeeName}`}>Reassign</button>
  </div>;
}

function TimeOffCell({ request }) {
  return <div className={`planner-time-off ${request.status.toLowerCase()}`}>
    <b>{request.type || "Personal leave"}</b><span>Time off · {request.status}</span>
  </div>;
}
const leaveOnDay = (requests, weekStart, index) => {
  const date = new Date(weekStart);
  date.setDate(date.getDate() + index);
  const day = toDateParam(date);
  return requests.filter(item => item.startDate <= day && day <= item.endDate);
};

function EmployeeView({ totals, onCreate, timeOff, employees, shifts, days, weekStart, selected, toggle, open, reassign, busy }) {
  return <><div className="planner-grid card"><div className="planner-grid-row planner-grid-head"><b>Employee</b>{days.map((day, index) => <button className="calendar-add" key={day} aria-label={`Create shift on ${day}`} onClick={() => onCreate({ day: index })}>{day} ＋</button>)}<b className="hours-column">Weekly hours</b></div>
    {employees.map(employee => <div className="planner-grid-row" key={employee.employeeId} onDragOver={e => e.preventDefault()} onDrop={e => { const shift=shifts.find(x => x.id === Number(e.dataTransfer.getData("text/shift-id"))); if (shift && !busy) reassign(shift, employee.employeeId); }}>
      <strong>{employee.fullName}<small>{employee.positionTitle || "Unassigned"}</small></strong>
      {days.map((day, index) => {
        const leave = leaveOnDay(timeOff.filter(item => item.employeeId === employee.employeeId), weekStart, index);
        const daily = shifts.filter(x => x.employeeId === employee.employeeId && dayIndex(x.startTime, weekStart) === index);
        return <div className="planner-day-cell" key={day}>
          {leave.map(item => <TimeOffCell key={item.id} request={item} />)}
          {daily.map(shift => <ShiftCell key={shift.id} shift={shift} selected={selected.includes(shift.id)} toggle={toggle} open={open} />)}
          {!leave.some(item => item.status === "Approved") && (
            <button className="calendar-add" disabled={busy} aria-label={`Create shift for ${employee.fullName} on ${day}`}
              onClick={() => onCreate({ day: index, employeeId: employee.employeeId })}>
              {!daily.length && !leave.length && <span>OFF </span>}＋
            </button>
          )}
        </div>;
      })}
      <span className="hours-column weekly-paid">{duration(totals.get(employee.employeeId))}</span>
    </div>)}</div><MobileEmployeeView totals={totals} onCreate={onCreate} timeOff={timeOff} employees={employees} shifts={shifts} days={days} weekStart={weekStart} open={open} /></>;
}

function MobileEmployeeView({ totals, onCreate, timeOff, employees, shifts, days, weekStart, open }) {
  const [day, setDay] = useState(() => Math.max(0, Math.min(6, Math.floor((new Date() - weekStart) / 86400000))));
  useEffect(() => { setDay(Math.max(0, Math.min(6, Math.floor((new Date() - weekStart) / 86400000)))); }, [weekStart]);
  const employeeById = Object.fromEntries(employees.map(employee => [employee.employeeId, employee]));
  const dayShifts = shifts.filter(shift => dayIndex(shift.startTime, weekStart) === day).sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
  const moveDay = direction => setDay(value => Math.max(0, Math.min(6, value + direction)));
  return <section className="mobile-planner" aria-label="Daily schedule">
    <div className="mobile-day-tabs" role="tablist" aria-label="Choose schedule day">{days.map((label, index) => <button key={label} id={`day-tab-${index}`} role="tab" aria-controls="mobile-day-panel" tabIndex={day === index ? 0 : -1} aria-selected={day === index} onKeyDown={event => tabKeyboard(event, index, days.length, setDay)} onClick={() => setDay(index)}><span>{label.split(" ")[0]}</span><b>{label.match(/\d+/)?.[0] ?? index + 1}</b></button>)}</div>
    <div id="mobile-day-panel" role="tabpanel" aria-labelledby={`day-tab-${day}`} tabIndex={0}>
    <div className="mobile-day-heading"><button disabled={day === 0} onClick={() => moveDay(-1)} aria-label="Previous day">←</button><div><b>{days[day]}</b><span>{dayShifts.length} {dayShifts.length === 1 ? "shift" : "shifts"}</span></div><button disabled={day === 6} onClick={() => moveDay(1)} aria-label="Next day">→</button></div>
    <Button tone="gray" onClick={() => onCreate({ day })}>+ Create shift for {days[day]}</Button>
    {leaveOnDay(timeOff, weekStart, day).map(item => <div key={item.id}><b>{item.employeeName}</b><TimeOffCell request={item} /></div>)}
    <div className="mobile-shift-list">{dayShifts.length ? dayShifts.map(shift => { const employee = employeeById[shift.employeeId]; const initials = (employee?.fullName || shift.employeeName || "Open shift").split(" ").map(part => part[0]).slice(0, 2).join(""); return <button className="mobile-shift-card" key={shift.id} onClick={() => open(shift)}><span className="mobile-shift-avatar">{initials}</span><span className="mobile-shift-copy"><b>{employee?.fullName || shift.employeeName || "Open shift"}</b><small>{shift.role || employee?.positionTitle || "Shift"}</small><strong>{shift.isWorkingDayOff && "WHOFF · "}{formatShiftRange(shift.startTime, shift.endTime)}</strong><span className="weekly-paid">{duration(totals.get(shift.employeeId))} this week</span><span className="mobile-shift-action">Edit or reassign</span></span><span className={`mobile-shift-status ${shift.isPublished ? "published" : "draft"}`}>{shift.isPublished ? "Published" : "Draft"}</span><span className="mobile-shift-chevron" aria-hidden="true">›</span></button>; }) : <div className="mobile-schedule-empty"><b>No shifts scheduled</b><span>This day is clear. Choose another day to continue.</span></div>}</div>
    </div>
  </section>;
}

function PositionView({ totals, shifts, selected, toggle, open }) {
  const groups = Object.entries(shifts.reduce((all, shift) => { const key=shift.role || "Unassigned"; (all[key] ||= []).push(shift); return all; }, {})).sort();
  if (!groups.length) return <StateMessage title="No shifts match these filters" detail="Clear the filters or create a shift to start planning." />;
  return <div className="position-view">{groups.map(([position, items]) => <section className="card" key={position}><h2>{position}</h2>{items.sort((a,b) => new Date(a.startTime)-new Date(b.startTime)).map(shift => <ShiftCell employeeSummary={`${shift.employeeName || shift.employeeId} · ${duration(totals.get(shift.employeeId))} this week`} key={shift.id} shift={shift} selected={selected.includes(shift.id)} toggle={toggle} open={open} />)}</section>)}</div>;
}

function CoverageView({ onCreate, shifts, requirements, employees, weekStart, days, positionFilter }) {
  const [day, setDay] = useState(0);
  const hours = Array.from({ length:24 }, (_, i) => i);
  const date = new Date(weekStart); date.setDate(date.getDate() + day);
  const datePart = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const dayName = date.toLocaleDateString("en-US", { weekday:"long" });
  const relevant = requirements.filter(x => x.isActive && x.dayOfWeek === dayName && (!positionFilter || x.positionTitle === positionFilter));
  const count = hour => { const slot = new Date(toOrganizationInstant(`${datePart}T${String(hour).padStart(2, "0")}:00:00`)); return shifts.filter(shift => new Date(shift.startTime) <= slot && new Date(shift.endTime) > slot && (!positionFilter || (shift.role?.trim() || employees[shift.employeeId]?.positionTitle) === positionFilter)).length; };
  const required = hour => relevant.filter(x => { const start=Number(String(x.startTime).slice(0,2)), end=Number(String(x.endTime).slice(0,2)); return start < end ? hour >= start && hour < end : hour >= start || hour < end; }).reduce((sum,x) => sum + x.requiredEmployees, 0);
  const add = hour => onCreate({ day, hour });
  return <section className="coverage-view card">
    <div className="coverage-day-tabs">{days.map((label,index) => <button className={day === index ? "active" : ""} onClick={() => setDay(index)} key={label}>{label}</button>)}</div>
    <p>Choose a day, then click a time or staffing count to create a shift.</p>
    <div className="coverage-scroll"><table>
      <thead><tr><th>Time</th>{hours.map(hour => <th key={hour}>
        <button className="calendar-add" aria-label={`Create shift on ${days[day]} at ${formatClock(`${hour}:00`)}`} onClick={() => add(hour)}>{formatClock(`${hour}:00`)}</button>
      </th>)}</tr></thead>
      <tbody>{["Required", "Scheduled"].map(row => <tr key={row}><th>{row}</th>{hours.map(hour => {
        const value = row === "Required" ? required(hour) : count(hour);
        const gap = row === "Scheduled" && value < required(hour);
        return <td className={gap ? "gap" : ""} key={hour}>
          <button className="calendar-add" aria-label={`${value} ${row.toLowerCase()} · Add shift on ${days[day]} at ${formatClock(`${hour}:00`)}`} onClick={() => add(hour)}>
            {value}{gap && <small>GAP</small>}
          </button>
        </td>;
      })}</tr>)}</tbody>
    </table></div>
  </section>;
}
