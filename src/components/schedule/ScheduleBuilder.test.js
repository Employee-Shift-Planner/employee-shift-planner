import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ScheduleBuilder from "./ScheduleBuilder";

const mockUpdateAsync = jest.fn(() => Promise.resolve());
const mockCreateAsync = jest.fn(() => Promise.resolve({ id:99 }));
const mockCancelAsync = jest.fn(() => Promise.resolve());
jest.mock("../../api/schedule", () => ({
  useUpdateShift: () => ({ mutateAsync:mockUpdateAsync, isPending:false, isError:false }),
  useCreateShift: () => ({ mutateAsync:mockCreateAsync, isPending:false, isError:false }),
  useCancelShift: () => ({ mutateAsync:mockCancelAsync, isPending:false, isError:false }),
  useShiftCandidates: () => ({ data:[{ employeeId:"E2", fullName:"Alicia Reid", status:"Available" }], isPending:false }),
}));

const weekStart = new Date(2026, 8, 14);
const days = ["MON 14", "TUE 15", "WED 16", "THU 17", "FRI 18", "SAT 19", "SUN 20"];
const employees = [
  { employeeId:"E1", fullName:"John Brown", positionTitle:"Server" },
  { employeeId:"E2", fullName:"Alicia Reid", positionTitle:"Server" },
];
const shifts = [{ id:10, employeeId:"E1", employeeName:"John Brown", startTime:"2026-09-14T08:00:00-05:00", endTime:"2026-09-14T16:00:00-05:00", role:"Dining", breakMinutes:30, status:true, isPublished:false }];

beforeEach(() => { mockUpdateAsync.mockClear(); mockCreateAsync.mockClear(); mockCancelAsync.mockClear(); });

test("switches between employee, position, and demand coverage views", () => {
  render(<ScheduleBuilder shifts={shifts} employees={employees} requirements={[{ id:1, dayOfWeek:"Monday", startTime:"08:00", endTime:"12:00", requiredEmployees:2, isActive:true, positionTitle:"Server" }]} weekStart={weekStart} days={days} onOpenShift={() => {}} />);
  expect(screen.getByText("John Brown")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name:"Position view" }));
  expect(screen.getByRole("heading", { name:"Dining" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name:"Coverage view" }));
  expect(screen.getByText("Required")).toBeInTheDocument();
  expect(screen.getAllByText("GAP").length).toBeGreaterThan(0);
});

test("supports selection, duplication, and drag reassignment", async () => {
  const { container } = render(<ScheduleBuilder shifts={shifts} employees={employees} requirements={[]} weekStart={weekStart} days={days} onOpenShift={() => {}} />);
  fireEvent.click(screen.getByRole("checkbox", { name:/Select John Brown/ }));
  fireEvent.click(screen.getByRole("button", { name:"Duplicate" }));
  await waitFor(() => expect(mockCreateAsync).toHaveBeenCalledWith(expect.objectContaining({ id:0, employeeId:"E1" })));

  const shift = container.querySelector(".planner-shift");
  const target = screen.getAllByText("Alicia Reid").find(element => element.tagName === "STRONG").closest(".planner-grid-row");
  const transfer = { setData:jest.fn(), getData:() => "10" };
  fireEvent.dragStart(shift, { dataTransfer:transfer });
  fireEvent.drop(target, { dataTransfer:transfer });
  await waitFor(() => expect(mockUpdateAsync).toHaveBeenCalledWith(expect.objectContaining({ id:10, employeeId:"E2" })));
});

test("view tabs support arrow keys and connect to the active panel", () => {
  render(<ScheduleBuilder shifts={shifts} employees={employees} requirements={[]} weekStart={weekStart} days={days} onOpenShift={() => {}} />);
  const employee = screen.getByRole("tab", { name: "Employee view" });
  employee.focus();
  fireEvent.keyDown(employee, { key: "ArrowRight" });
  const position = screen.getByRole("tab", { name: "Position view" });
  expect(position).toHaveFocus();
  expect(position).toHaveAttribute("aria-selected", "true");
  expect(document.getElementById(position.getAttribute("aria-controls"))).toHaveAttribute("role", "tabpanel");
});

test("reassignment is available as a button without dragging", () => {
  const open = jest.fn();
  render(<ScheduleBuilder shifts={shifts} employees={employees} requirements={[]} weekStart={weekStart} days={days} onOpenShift={open} />);
  fireEvent.click(screen.getByRole("button", { name: "Reassign shift for John Brown" }));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 10, focusAssignment: true }));
});


test("coverage filters use the assigned shift role for rotating employees", () => {
  render(<ScheduleBuilder shifts={shifts} employees={employees} requirements={[
    { id:1, dayOfWeek:"Monday", startTime:"08:00", endTime:"12:00", requiredEmployees:1, isActive:true, positionTitle:"Dining" }
  ]} weekStart={weekStart} days={days} onOpenShift={() => {}} />);
  fireEvent.click(screen.getByRole("tab", { name:"Coverage view" }));
  fireEvent.change(screen.getByLabelText("Position"), { target:{ value:"Dining" } });
  expect(within(screen.getByRole("row", { name:/Scheduled/ })).getByRole("button", { name: /scheduled .* at 8:00 AM/ })).toHaveTextContent("1");
  expect(screen.queryByText("GAP")).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Position"), { target:{ value:"Server" } });
  expect(within(screen.getByRole("row", { name:/Scheduled/ })).getByRole("button", { name: /scheduled .* at 8:00 AM/ })).toHaveTextContent("0");
});


test("shows leave on each calendar day with pending and approved labels", () => {
  const { container } = render(<ScheduleBuilder shifts={[]} employees={employees} requirements={[]} weekStart={weekStart} days={days} onOpenShift={() => {}} timeOff={[
    { id:1, employeeId:"E1", employeeName:"John Brown", type:"Vacation", status:"Approved", startDate:"2026-09-13", endDate:"2026-09-15" },
    { id:2, employeeId:"E2", employeeName:"Alicia Reid", type:"Sick leave", status:"Pending", startDate:"2026-09-16", endDate:"2026-09-16" },
    { id:3, employeeId:"E2", type:"Rejected leave", status:"Rejected", startDate:"2026-09-16", endDate:"2026-09-16" },
  ]} />);
  expect(container.querySelectorAll(".planner-grid .planner-time-off.approved")).toHaveLength(2);
  expect(container.querySelectorAll(".planner-grid .planner-time-off.pending")).toHaveLength(1);
  expect(screen.queryByText("Rejected leave")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name:"Position view" }));
  expect(screen.getByRole("heading", { name:"Time off this week" })).toBeInTheDocument();
});

test("working a day off keeps the shift hours visible in both clock formats", () => {
  const planner = () => <ScheduleBuilder shifts={[{ ...shifts[0], isWorkingDayOff:true }]} employees={employees} requirements={[]} weekStart={weekStart} days={days} onOpenShift={() => {}} />;
  const { container, rerender } = render(planner());
  expect(container.querySelector(".planner-shift")).toHaveTextContent("WHOFF 8:00 AM–4:00 PM");
  localStorage.setItem("planner-time-format", "24");
  rerender(planner());
  localStorage.removeItem("planner-time-format");
  expect(container.querySelector(".planner-shift")).toHaveTextContent("WHOFF 08:00–16:00");
});
