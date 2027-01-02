import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Request } from "cross-fetch";
import App from "./App";
import { clearSession, storeSession } from "./api/client";
import { createQueryClient, retryQuery } from "./lib/queryClient";
import ErrorBoundary from "./components/feedback/ErrorBoundary";

const account = { id: 1, email: "manager@example.com", role: "Administrator" };
const reply = value => Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify(value) });
function renderRoute(path) {
  const router = createMemoryRouter([{ path: "*", element: <App /> }], { initialEntries: [path] });
  render(<QueryClientProvider client={createQueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
  return router;
}
beforeEach(() => {
  global.Request = Request;
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  storeSession("test-token", account);
  jest.spyOn(global, "fetch").mockImplementation(url => {
    if (String(url).endsWith("/auth/login")) return reply({ token: "new-token", user: account });
    if (String(url).includes("Organization")) return reply({ currency: "JMD", timeZone: "America/Jamaica" });
    return reply([]);
  });
});
afterEach(() => { jest.restoreAllMocks(); clearSession(); });

test("leaving a dirty employee form requires confirmation and cancel retains inputs", async () => {
  const router = renderRoute("/employees/new");
  fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Unsaved" } });
  fireEvent.click(screen.getAllByRole("link", { name: "Schedule", exact: true })[0]);
  const dialog = await screen.findByRole("dialog");
  expect(dialog).toHaveTextContent("You have unsaved changes");
  await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" })); });
  expect(screen.getByLabelText("First name")).toHaveValue("Unsaved");
  expect(router.state.location.pathname).toBe("/employees/new");
  fireEvent.click(screen.getAllByRole("link", { name: "Schedule", exact: true })[0]);
  fireEvent.click(await screen.findByRole("button", { name: "Discard changes" }));
  await waitFor(() => expect(router.state.location.pathname).toBe("/schedule"));
});

test("session expiry preserves mounted form values through reauthentication", async () => {
  renderRoute("/employees/new");
  fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Unsaved" } });
  act(() => clearSession());
  const dialog = await screen.findByRole("dialog", { name: "Your session expired" });
  expect(screen.getByLabelText("First name")).toHaveValue("Unsaved");
  fireEvent.change(within(dialog).getByLabelText("Password"), { target: { value: "Password-123" } });
  fireEvent.click(within(dialog).getByRole("button", { name: "Continue editing" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(screen.getByLabelText("First name")).toHaveValue("Unsaved");
});

test("employee creation advances through basics, employment and review", async () => {
  renderRoute("/employees/new");
  fireEvent.change(screen.getByLabelText("Employee ID"), { target: { value: "E1" } });
  fireEvent.change(screen.getByLabelText("First name"), { target: { value: "Alex" } });
  fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Brown" } });
  fireEvent.click(screen.getByRole("button", { name: "Continue", exact: true }));
  expect(screen.getByText("Employment and scheduling")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Continue", exact: true }));
  expect(screen.getByRole("heading", { name: "Review employee" })).toBeInTheDocument();
  expect(screen.getByText("Alex")).toBeInTheDocument();
});

test.each([403, 404, 401, 429])("does not retry HTTP %s", status => expect(retryQuery(0, { status })).toBe(false));
test("a transient error is retried only once", () => {
  expect(retryQuery(0, { status: 503 })).toBe(true);
  expect(retryQuery(1, { status: 503 })).toBe(false);
});
test("render failures show a recovery action", () => {
  jest.spyOn(console, "error").mockImplementation(() => {});
  function Broken() { throw new Error("render failed"); }
  render(<ErrorBoundary><Broken /></ErrorBoundary>);
  expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Reload page" })).toBeInTheDocument();
});


test("submitting a new time-off request still protects unsaved review notes", async () => {
  global.fetch.mockImplementation(url => {
    if (String(url).includes("TimeOffRequests")) return reply([{ id: 7, employeeId: "E2", employeeName: "Sam", status: "Pending", startDate: "2026-01-01", endDate: "2026-01-01", reason: "Appointment" }]);
    if (String(url).endsWith("/Employee")) return reply([{ employeeId: "E1", fullName: "Alex" }]);
    return reply([]);
  });
  const router = renderRoute("/time-off");
  const note = await screen.findByRole("textbox", { name: "Review note for Sam" });
  fireEvent.change(note, { target: { value: "Keep this review draft" } });
  await screen.findByRole("option", { name: "Alex" });
  fireEvent.change(screen.getByLabelText("Employee"), { target: { value: "E1" } });
  fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Vacation" } });
  fireEvent.click(screen.getByRole("button", { name: "Submit request" }));
  await screen.findByText("Time-off request submitted for review.");
  fireEvent.click(screen.getAllByRole("link", { name: "Schedule", exact: true })[0]);
  const dialog = await screen.findByRole("dialog");
  expect(dialog).toHaveTextContent("You have unsaved changes");
  await act(async () => { fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" })); });
  expect(note).toHaveValue("Keep this review draft");
  expect(router.state.location.pathname).toBe("/time-off");
});

test("calendar creation prefills an employee and saves a draft without navigating away", async () => {
  let covered = false;
  global.fetch.mockImplementation(url => {
    if (String(url).includes("/Schedule/batch")) covered = true;
    if (String(url).includes("/StaffingRequirements/coverage")) return reply(covered ? [] : [{
      requirementId: 1, dayOfWeek: "Wednesday", date: "2026-09-16", startTime: "08:00", endTime: "12:00",
      positionTitle: "Server", scheduledEmployees: 0, requiredEmployees: 1, missingEmployees: 1,
    }]);
    if (String(url).endsWith("/Employee")) return reply([{ employeeId: "E1", fullName: "Alex", positionTitle: "Server" }]);
    if (String(url).includes("/Schedule/candidates")) return reply([{ employeeId: "E1", fullName: "Alex", status: "Available" }]);
    if (String(url).includes("Organization")) return reply({ workWeekStartDay: 1, timeZone: "America/Jamaica" });
    return reply([]);
  });
  const router = renderRoute("/schedule?week=2026-09-14");
  const summary = await screen.findByText(/Staffing coverage needed · 1 gap/);
  expect(summary.closest("details")).not.toHaveAttribute("open");
  fireEvent.click(summary);
  expect(screen.getByText(/Server: 0\/1 scheduled/)).toBeVisible();
  fireEvent.click(await screen.findByRole("button", { name: "Create shift for Alex on WED 16" }));
  const dialog = await screen.findByRole("dialog", { name: /Create shift/ });
  expect(within(dialog).queryByLabelText(/Shift role|Required skill/i)).not.toBeInTheDocument();
  expect(within(dialog).getByLabelText("Starts")).toHaveValue("2026-09-16T08:00");
  expect(await within(dialog).findByRole("checkbox", { name: /Alex/ })).toBeChecked();
  fireEvent.click(within(dialog).getByText("Review shift"));
  fireEvent.click(await screen.findByText("Save draft"));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(global.fetch).toHaveBeenCalledWith(expect.stringContaining("/Schedule/batch"), expect.objectContaining({
    body: expect.stringContaining('"employeeId":"E1"'),
  }));
  await waitFor(() => expect(summary).not.toBeInTheDocument());
  const [, options] = global.fetch.mock.calls.find(([url]) => String(url).includes("/Schedule/batch"));
  const [shift] = JSON.parse(options.body);
  expect(shift).not.toHaveProperty("role");
  expect(shift).not.toHaveProperty("requiredSkill");
  expect(router.state.location.search).toBe("?week=2026-09-14");
});

test("a late coverage slot opens a four-hour shift across midnight", async () => {
  renderRoute("/schedule?week=2026-09-14");
  fireEvent.click(await screen.findByRole("tab", { name: "Coverage view" }));
  fireEvent.click(screen.getByRole("button", { name: "TUE 15" }));
  fireEvent.click(screen.getByRole("button", { name: "Create shift on TUE 15 at 11:00 PM" }));
  const dialog = await screen.findByRole("dialog", { name: /Create shift/ });
  expect(within(dialog).getByLabelText("Starts")).toHaveValue("2026-09-15T23:00");
  expect(within(dialog).getByLabelText("Ends")).toHaveValue("2026-09-16T03:00");
  const starts = within(dialog).getByLabelText("Starts");
  expect(within(dialog).getByText(/Ends 2026-09-16/)).toBeInTheDocument();
  fireEvent.change(starts, { target: { value: "2026-09-16T01:00" } });
  expect(within(dialog).getByText(/Wed, Sep 16, 2026/)).toBeInTheDocument();
  expect(within(dialog).queryByText(/Ends 2026-09-16/)).not.toBeInTheDocument();
  fireEvent.change(starts, { target: { value: "2026-09-15T23:00" } });
  fireEvent.click(within(dialog).getByText("Cancel"));
  expect(dialog).not.toBeInTheDocument();
});

test("weekly totals preview edits and refresh after saving a shift without a role", async () => {
  let shift = { id: 25, employeeId: "E1", employeeName: "Alex", startTime: "2026-09-16T08:00:00-05:00", endTime: "2026-09-16T16:00:00-05:00", breakMinutes: 30, status: true };
  global.fetch.mockImplementation((url, options) => {
    if (String(url).endsWith("/Employee")) return reply([{ employeeId: "E1", fullName: "Alex" }]);
    if (String(url).includes("/Schedule/week?")) return reply([shift]);
    if (String(url).includes("/Schedule/candidates")) return reply([{ employeeId: "E1", fullName: "Alex", status: "Available" }]);
    if (String(url).endsWith("/Schedule/25") && options.method === "PUT") shift = { ...shift, ...JSON.parse(options.body) };
    if (String(url).includes("Organization")) return reply({ workWeekStartDay: 1, timeZone: "America/Jamaica" });
    return reply([]);
  });
  renderRoute("/schedule?week=2026-09-14");
  const hours = await screen.findByText("7h 30m", { selector: ".hours-column" });
  expect(hours.previousElementSibling).toHaveClass("planner-day-cell");
  expect(hours.parentElement.lastElementChild).toBe(hours);
  expect(document.querySelector(".planner-grid-head").lastElementChild).toHaveTextContent("Weekly hours");
  fireEvent.click(document.querySelector(".planner-shift button"));
  const dialog = await screen.findByRole("dialog");
  fireEvent.change(within(dialog).getByLabelText("Ends"), { target: { value: "2026-09-16T17:00" } });
  expect(dialog).toHaveTextContent("7h 30m → 8h 30m");
  fireEvent.click(within(dialog).getByText("Save changes"));
  await screen.findByText("8h 30m", { selector: ".hours-column" });
});
