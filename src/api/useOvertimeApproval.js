import { useConfirm } from "../components/ui/ConfirmProvider";

export async function submitWithApproval(confirm, send, path, body) {
  try {
    return await send(path, body);
  } catch (error) {
    if (error.status !== 409 || error.body?.code !== "overtime_approval_required") throw error;
    const approved = await confirm(
      error.body.warnings.map(warning => warning.summary).join("\n\n") +
        "\n\nAllow this overtime or go back to adjust the schedule?",
      "Allow overtime", "Do not allow", "Overtime warning"
    );
    if (!approved) throw new Error("Overtime declined. Adjust the hours or choose another employee.");
    return send(path + "?allowOvertime=true", body);
  }
}

export default function useOvertimeApproval() {
  const confirm = useConfirm();
  return (send, path, body) => submitWithApproval(confirm, send, path, body);
}
