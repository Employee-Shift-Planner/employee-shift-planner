import { fireEvent, render, screen } from "@testing-library/react";
import OrganizationSettings from "./OrganizationSettings";

const mockMutate = jest.fn();
jest.mock("../../api/auth", () => ({ isAdministrator: () => true }));
const mockSettings = { data: { locationName:"Office", countryCode:"JM", regionCode:"", timeZone:"America/Jamaica", currency:"JMD", isConfigured:true, workWeekStartDay:1 } };
jest.mock("../../api/organization", () => ({
  useOrganizationSettings: () => mockSettings,
  useSaveOrganizationSettings: () => ({ mutate:mockMutate, reset:jest.fn() }),
}));

test("editing either work week boundary preserves a seven day week and saves it", () => {
  render(<OrganizationSettings />);
  expect(screen.getByLabelText("Work week ends")).toHaveValue("0");
  fireEvent.change(screen.getByLabelText("Work week starts"), { target:{ value:"0" } });
  expect(screen.getByLabelText("Work week ends")).toHaveValue("6");
  fireEvent.change(screen.getByLabelText("Work week ends"), { target:{ value:"4" } });
  expect(screen.getByLabelText("Work week starts")).toHaveValue("5");
  fireEvent.click(screen.getByRole("button", { name:"Save organization defaults" }));
  expect(mockMutate).toHaveBeenCalledWith(expect.objectContaining({ workWeekStartDay:5 }));
});


test("saves scheduling and payroll values as numbers", () => {
  render(<OrganizationSettings />);
  fireEvent.change(screen.getByLabelText("Minimum rest between shifts (hours)"), { target:{ value:"10" } });
  fireEvent.change(screen.getByLabelText("Default hourly rate"), { target:{ value:"1800" } });
  fireEvent.change(screen.getByLabelText("Overtime multiplier"), { target:{ value:"2" } });
  fireEvent.click(screen.getByRole("button", { name:"Save organization defaults" }));
  expect(mockMutate).toHaveBeenLastCalledWith(expect.objectContaining({
    minimumRestHours:10, hourlyRate:1800, overtimeMultiplier:2,
    maximumShiftHours:16, breakRequiredAfterHours:6, minimumBreakMinutes:30,
  }));
});

test("organization help supports hover, keyboard and tap without saving", () => {
  mockMutate.mockClear();
  render(<OrganizationSettings />);
  const button = screen.getByRole("button", { name: "Help for Overtime multiplier" });
  fireEvent.mouseEnter(button);
  expect(screen.getByRole("tooltip")).toHaveTextContent("time and a half");
  fireEvent.mouseLeave(button);
  expect(screen.queryByRole("tooltip")).toBeNull();
  fireEvent.focus(button);
  expect(screen.getByRole("tooltip")).toBeVisible();
  fireEvent.keyDown(button, { key: "Escape" });
  expect(screen.queryByRole("tooltip")).toBeNull();
  fireEvent.click(button);
  expect(screen.getByRole("tooltip")).toBeVisible();
  fireEvent.pointerDown(document.body);
  expect(screen.queryByRole("tooltip")).toBeNull();
  expect(mockMutate).not.toHaveBeenCalled();
});
