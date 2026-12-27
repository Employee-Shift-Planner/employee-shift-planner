import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "../../lib/queryClient";
import { get, post } from "../../api/client";
import StaffingRequirementsSettings from "./StaffingRequirementsSettings";

jest.mock("../../api/client", () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock("../../api/employees", () => ({ usePositions: () => ({ data: [] }) }));
jest.mock("../ui/ConfirmProvider", () => ({ useConfirm: () => jest.fn() }));

function show(items = []) {
  get.mockResolvedValue(items);
  post.mockResolvedValue({});
  render(<QueryClientProvider client={createQueryClient()}><StaffingRequirementsSettings /></QueryClientProvider>);
}

test("all days can be cleared and saved in week order", async () => {
  show();
  const all = screen.getByLabelText("All days");
  fireEvent.click(all);
  fireEvent.click(all);
  expect(screen.getByRole("button", { name: "Add requirement" })).toBeDisabled();
  fireEvent.click(all);
  fireEvent.click(screen.getByText("Add for 7 days"));
  await screen.findByRole("status");
  expect(post.mock.calls.map(([, body]) => body.dayOfWeek)).toEqual([
    "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday",
  ]);
});

test("keeps only unsaved days selected after a partial failure", async () => {
  show();
  post.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error("Unavailable"));
  fireEvent.click(screen.getByLabelText("Friday"));
  fireEvent.click(screen.getByText("Add for 2 days"));
  await screen.findByText(/Saved Monday/);
  expect(screen.getByLabelText("Monday")).toHaveAttribute("aria-pressed", "false");
  expect(screen.getByLabelText("Friday")).toHaveAttribute("aria-pressed", "true");
});

test("groups by weekday and sorts each group by start time", async () => {
  show(["Sunday", "Monday", "Monday"].map((dayOfWeek, id) => ({
    id, dayOfWeek, startTime: id === 2 ? "08:00" : "14:00", endTime: "17:00", isActive: true,
  })));
  const headings = await screen.findAllByRole("heading", { level: 4 });
  expect(headings.map(h => h.textContent)).toEqual(["Monday", "Sunday"]);
  expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("8:00 AM");
  fireEvent.change(screen.getByLabelText("Time format"), { target: { value: "24" } });
  expect(screen.getAllByRole("listitem")[0]).toHaveTextContent("08:00–17:00");
  localStorage.removeItem("planner-time-format");
});
