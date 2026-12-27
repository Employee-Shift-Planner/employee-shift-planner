import { submitWithApproval } from "./useOvertimeApproval";

const warning = {
  status: 409,
  body: { code: "overtime_approval_required", warnings: [{ summary: "Ann: 42 paid hours, 2 hours over." }] },
};
const body = { employeeId: "E1" };

test("declining overtime stops the submission", async () => {
  const send = jest.fn().mockRejectedValueOnce(warning);
  const confirm = jest.fn().mockResolvedValue(false);
  await expect(submitWithApproval(confirm, send, "/Schedule", body)).rejects.toThrow("Overtime declined");
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining("42 paid hours"), "Allow overtime", "Do not allow", "Overtime warning");
  expect(send).toHaveBeenCalledTimes(1);
});

test("approval retries the same request once", async () => {
  const send = jest.fn().mockRejectedValueOnce(warning).mockResolvedValueOnce("saved");
  await expect(submitWithApproval(() => true, send, "/Schedule", body)).resolves.toBe("saved");
  expect(send).toHaveBeenLastCalledWith("/Schedule?allowOvertime=true", body);
});

test("other conflicts cannot be overridden", async () => {
  const conflict = { status: 409, body: { message: "Rest period required" } };
  const confirm = jest.fn();
  await expect(submitWithApproval(confirm, jest.fn().mockRejectedValue(conflict), "/Schedule", body)).rejects.toBe(conflict);
  expect(confirm).not.toHaveBeenCalled();
});
