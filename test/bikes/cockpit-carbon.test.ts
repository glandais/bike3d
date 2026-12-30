import { testCockpits } from "./cockpit-helpers.ts";

testCockpits(
  ({ style, model }) =>
    style === "road" && !["custom", "pacer"].includes(model),
);
