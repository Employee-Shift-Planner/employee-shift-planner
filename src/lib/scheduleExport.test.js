import { scheduleGrid } from "./scheduleExport";

beforeEach(() => localStorage.setItem("organization-timezone", "America/Jamaica"));
afterEach(() => localStorage.removeItem("organization-timezone"));

const week = new Date(2026, 9, 12);
const employees = [{ employeeId: "E1", fullName: "John Brown" }, { employeeId: "E2", fullName: "Alicia Reid" }];

test("builds a seven-day roster with shaded-cell OFF values and organization-local overnight times", () => {
  const shifts = [
    { employeeId: "E1", startTime: "2026-10-13T03:00:00Z", endTime: "2026-10-13T11:00:00Z" },
    { employeeName: "Guest worker", startTime: "2026-10-12T13:00:00Z", endTime: "2026-10-12T21:00:00Z" },
  ];
  const grid = scheduleGrid(week, shifts, employees);
  expect(grid.headers).toEqual(["NAMES", "12\nMON", "13\nTUE", "14\nWED", "15\nTHU", "16\nFRI", "17\nSAT", "18\nSUN", "WEEKLY\nHOURS"]);
  expect(grid.rows).toEqual([
    ["JOHN BROWN", "10p-6a (+1d)", ...Array(6).fill("OFF"), "8h"],
    ["ALICIA REID", ...Array(7).fill("OFF"), "0h"],
    ["GUEST WORKER", "8a-4p", ...Array(6).fill("OFF"), "8h"],
  ]);
});

test("keeps multiple shifts in time order in one cell and excludes shifts outside the week", () => {
  const grid = scheduleGrid(week, [
    { employeeId: "E1", startTime: "2026-10-12T17:30:00-05:00", endTime: "2026-10-12T21:00:00-05:00" },
    { employeeId: "E1", startTime: "2026-10-11T08:00:00-05:00", endTime: "2026-10-11T12:00:00-05:00" },
    { employeeId: "E1", startTime: "2026-10-12T08:00:00-05:00", endTime: "2026-10-12T12:00:00-05:00" },
  ], employees);
  expect(grid.rows[0][1]).toBe("8a-12p\n5:30p-9p");
  expect(scheduleGrid(week, [], []).rows).toEqual([]);
});

test("shows WHOFF and military time for an overnight assignment", () => {
  localStorage.setItem("planner-time-format", "24");
  const grid = scheduleGrid(week, [{
    employeeId: "E1", isWorkingDayOff: true,
    startTime: "2026-10-12T16:00:00-05:00", endTime: "2026-10-13T00:00:00-05:00",
  }], employees);
  localStorage.removeItem("planner-time-format");
  expect(grid.rows[0][1]).toBe("WHOFF 16:00-00:00 (+1d)");
});

test("omits the overnight marker only in PDF schedules", () => {
  const shifts = [{ employeeId: "E1", startTime: "2026-10-12T22:00:00-05:00", endTime: "2026-10-13T06:00:00-05:00" }];
  expect(scheduleGrid(week, shifts, employees, "pdf").rows[0][1]).toBe("10p-6a");
  expect(scheduleGrid(week, shifts, employees, "excel").rows[0][1]).toBe("10p-6a (+1d)");
});

test.each(["pdf", "excel"])("%s ends with paid hours including overnight carry-in and excluding next week", format => {
  const shifts = [
    { employeeId: "E1", startTime: "2026-10-11T22:00:00-05:00", endTime: "2026-10-12T02:00:00-05:00", breakMinutes: 30 },
    { employeeId: "E1", startTime: "2026-10-18T21:00:00-05:00", endTime: "2026-10-19T05:00:00-05:00", isWorkingDayOff: true },
  ];
  const grid = scheduleGrid(week, shifts, employees, format);
  expect(grid.headers[8]).toBe("WEEKLY\nHOURS");
  expect(grid.rows[0][8]).toBe("4h 30m");
  expect(grid.rows[1][8]).toBe("0h");
});
