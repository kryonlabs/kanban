import { Snackbar } from "ziran/mui/snackbar";
import { error } from "./store";

export function ErrorNotice() {
  return (
    <Snackbar
      id="kanban-error-notice"
      open={() => error.value !== ""}
      message={() => error.value}
      action={() => "Dismiss"}
      autoHideDuration={0}
      onClose={() => {
        error.value = "";
      }}
    />
  );
}
