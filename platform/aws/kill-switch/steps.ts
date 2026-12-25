// Runs the steps of the switch here, for tests. Knows only the kinds of steps
// that the switch uses, and stops at anything else.
export type Json =
  null | string | number | boolean | Json[] | { [key: string]: Json };
type Fields = { [key: string]: Json };
type State = Fields & { Type: string; Next?: string; End?: boolean };
type Machine = { StartAt: string; States: Record<string, State> };
type Call = (resource: string, input: Fields) => Fields;

const at = (path: Json, input: Json) =>
  String(path)
    .split(".")
    .slice(1)
    .reduce((value, key) => {
      const found = (value as Fields)[key];
      if (found === undefined) throw Error("No " + path);
      return found;
    }, input);
/** Fill in the fields whose names end in ".$". */
const fill = (wish: Json, input: Json): Json =>
  wish && typeof wish === "object" && !Array.isArray(wish)
    ? Object.fromEntries(
        Object.entries(wish).map(([key, value]) =>
          key.endsWith(".$")
            ? [key.slice(0, -2), at(value, input)]
            : [key, fill(value, input)],
        ),
      )
    : wish;

function step(state: State, input: Json, call: Call): Json {
  switch (state.Type) {
    case "Pass":
      return state.Result;
    case "Task":
      return call(
        String(state.Resource),
        fill(state.Parameters, input) as Fields,
      );
    case "Map":
      return (at(state.ItemsPath, input) as Json[]).map((item) =>
        run(state.ItemProcessor as unknown as Machine, item, call),
      );
    case "Parallel":
      return (state.Branches as unknown as Machine[]).map((branch) =>
        run(branch, input, call),
      );
    default:
      throw Error("Unknown step " + state.Type);
  }
}

export function run(machine: Machine, input: Json, call: Call): Json {
  let name: string | undefined = machine.StartAt;
  while (name) {
    const state: State = machine.States[name];
    const { MaxAttempts = 0 } = ((state.Retry as Fields[]) ?? [{}])[0];
    for (let tries = 0; ; tries++)
      try {
        const result = step(state, input, call);
        input = state.ResultPath
          ? {
              ...(input as Fields),
              [String(state.ResultPath).slice(2)]: result,
            }
          : result;
        name = state.Next;
        break;
      } catch (error) {
        if (tries < Number(MaxAttempts)) continue;
        if (!state.Catch) throw error;
        name = String((state.Catch as Fields[])[0].Next);
        break;
      }
  }
  return input;
}
