import { duration, paidMinutes, weekBounds, weeklyMinutes } from "./weeklyHours";

test("splits overnight shifts at local midnight and deducts each break once", () => {
  const shift = { employeeId: "A", startTime: "2026-09-20T22:00", endTime: "2026-09-21T03:00", breakMinutes: 30 };
  const first = weekBounds(new Date(2026, 8, 14));
  const next = weekBounds(new Date(2026, 8, 21));
  expect(paidMinutes(shift, first)).toBe(120);
  expect(duration(paidMinutes(shift, next))).toBe("2h 30m");
  expect(weeklyMinutes([shift, { ...shift, status: false }], first).get("A")).toBe(120);
});
