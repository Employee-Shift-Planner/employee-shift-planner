import "./ShiftDetailsCard.css";

const BREAK_OPTIONS = [0, 15, 30, 45, 60, 90, 120];

export default function ShiftDetailsCard({ shift, onChange }) {
  const breaks = BREAK_OPTIONS.includes(Number(shift.breakMinutes)) ? BREAK_OPTIONS : [Number(shift.breakMinutes), ...BREAK_OPTIONS].sort((a, b) => a - b);
  return (
    <section className="card details">
      <h2>Shift details</h2>
      <label>Starts<input type="datetime-local" value={shift.startTime} onChange={(e) => onChange("startTime", e.target.value)} required /></label>
      <label>Ends<input type="datetime-local" value={shift.endTime} onChange={(e) => onChange("endTime", e.target.value)} required /></label>
      <label>Break<select value={shift.breakMinutes} onChange={(e) => onChange("breakMinutes", e.target.value)}>{breaks.map(minutes => <option key={minutes} value={minutes}>{minutes ? `${minutes} minutes` : "No break"}</option>)}</select></label>
      <label className="working-day-off"><input type="checkbox" checked={!!shift.isWorkingDayOff} onChange={e => onChange("isWorkingDayOff", e.target.checked)} />WHOFF · Working on a day off</label>
      <label>Notes<textarea value={shift.notes} onChange={(e) => onChange("notes", e.target.value)} /></label>
    </section>
  );
}
