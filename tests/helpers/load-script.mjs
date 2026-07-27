import fs from "node:fs";
import vm from "node:vm";

export function loadScript(path, globals = {}) {
  const context = vm.createContext({
    console,
    ...globals,
  });
  vm.runInContext(fs.readFileSync(path, "utf8"), context, { filename: path });
  return {
    context,
    get(name) {
      return vm.runInContext(name, context);
    },
  };
}
