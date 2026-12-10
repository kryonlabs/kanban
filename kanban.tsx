import { App } from "./src/app";
import { runCommandLine } from "./src/command-line";

runCommandLine();

export default (
  <window title="Kanban" w={1200} h={760}>
    <App />
  </window>
);
