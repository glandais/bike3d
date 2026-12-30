import { testCalipers } from "./calipers-helpers.ts";

testCalipers((model) => !["custom", "venge", "pacer"].includes(model));
