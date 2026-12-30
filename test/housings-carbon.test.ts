import { testHousings } from "./housings-helpers.ts";

testHousings((model) => !["custom", "venge", "pacer"].includes(model));
