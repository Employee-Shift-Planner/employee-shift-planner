import { useState } from "react";
import { timeFormat } from "../../lib/format";
import "./TimeFormatPicker.css";

export default function useTimeFormatPicker() {
  const [value, setValue] = useState(timeFormat);
  return (
    <label className="time-format-picker">Time format
      <select value={value} onChange={event => {
        localStorage.setItem("planner-time-format", event.target.value);
        setValue(event.target.value);
      }}>
        <option value="12">12-hour (AM/PM)</option>
        <option value="24">24-hour (military)</option>
      </select>
    </label>
  );
}
