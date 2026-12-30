import { testGears } from "./gears-helpers.ts";

testGears((groupset) => !groupset.startsWith("shimano"));
