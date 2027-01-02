import { useState } from "react";
import "./AssignEmployees.css";

/** Candidate list for a shift, each row showing why they can or cannot take it. */
export default function AssignEmployees({ candidates, selectedIds, onSelect, disabled = false }) {
  const [query, setQuery] = useState("");
  const matches = candidates.filter(candidate =>
    (candidate.fullName ?? candidate.name ?? "").toLowerCase().includes(query.trim().toLowerCase())
  );
  return (
    <section className="card assign">
      <h2>Assign employees</h2>
      {candidates.length > 5 && <input className="employee-search" type="search" aria-label="Search employees" placeholder="Search by name" value={query} onChange={event => setQuery(event.target.value)} />}
      {candidates.length > 0 && !matches.length && <p>No matching employees. Try another name.</p>}
      {!candidates.length ? <p>No eligible employees found. Adjust the shift details or check employee availability.</p> : null}
      <p role="status">{selectedIds.length} selected · {candidates.filter(candidate => candidate.status === "Available").length} available</p>
      <div className="assign-list" role="region" aria-label="Employee candidates" tabIndex={0}>
      {matches.map((candidate) => (
        <label key={candidate.employeeId}>
          <span><input type="checkbox" name="employeeIds" checked={selectedIds.includes(candidate.employeeId)} disabled={disabled || (candidate.status !== "Available" && !selectedIds.includes(candidate.employeeId))} onChange={() => onSelect(candidate.employeeId)} /> {candidate.fullName ?? candidate.name}</span>
          <span>{candidate.status}</span>
          {candidate.status === "Available" && candidate.detail && (
            <small className="overtime-preview">Overtime warning · {candidate.detail}</small>
          )}
        </label>
      ))}
      </div>
    </section>
  );
}
