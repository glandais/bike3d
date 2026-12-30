import type { BikeState, RoadState } from "../state.ts";
import type { BikeStyle } from "../geometry.ts";
import {
  cassettesOf,
  familyOf,
  findGroupset,
  fitsDerailleur,
  GROUPSETS,
  maxCogOf,
  roadParts,
  type Groupset,
} from "../groupsets.ts";
import { t } from "../i18n/i18n.ts";
import {
  misfit,
  mountedParts,
  ownParts,
  partsFor,
  type Parts,
  type PartSlot,
} from "../parts.ts";
import { PRESETS } from "../presets.ts";
import type { State } from "../state.ts";
import type { Option, Page } from "./part-pages.ts";
import { barDetail, millimetres, partText } from "./part-texts.ts";

/* The pages of the parts: what each one offers on the current bike */

export interface Choices {
  state: () => State;
  /** The one which is drawn */
  saddleHeight: () => number;
  chooseFrame: (model: BikeState["model"]) => void;
  choosePart: <S extends PartSlot>(slot: S, name: Parts[S]) => void;
  chooseRoad: (change: (road: RoadState) => void) => void;
}

const frameName = (style: BikeStyle, model: BikeState["model"]): string =>
  PRESETS.find((p) => p.model === model)?.name ?? t.parts.custom[style];

function frameDetail(model: BikeState["model"]): string {
  const origin = PRESETS.find((p) => p.model === model);
  if (!origin) return t.parts.frameDetail;
  const { size, year, kind } = origin;
  return t.presets.details(size, year, t.presets.kinds[kind]);
}

/** Without the numbers of its sprockets */
const shortName = ({ name }: Groupset): string => name.split(",")[0];

const teethOf = (rings: number[]): string => rings.toReversed().join("/");

export function partPages({
  state,
  saddleHeight,
  chooseFrame,
  choosePart,
  chooseRoad,
}: Choices): Page[] {
  const style = () => state().style;
  const bike = () => state().bikes[style()];
  const road = () => state().road;
  const mounted = () => mountedParts(style(), bike());

  /** Every part of a slot, with what prevents some of them */
  const options = (slot: PartSlot) => (): Option[] => {
    const { model, cockpit } = bike();
    // Another kind of bar may be there for now
    const own = ownParts(style(), model)[slot];
    const usual = ownParts(style(), model, cockpit.kind)[slot];
    return partsFor(slot, style(), model).map((value) => {
      const reason = misfit(slot, value, style(), model);
      return {
        value,
        ...partText(slot, value),
        own: value === own || (slot !== "bar" && value === usual),
        ...(reason && { reason: t.parts.reasons[reason] }),
      };
    });
  };
  const slotPage = (
    slot: PartSlot,
    page: Pick<Page, "group"> & Partial<Page>,
    detail?: () => string,
  ): Page => ({
    id: slot,
    current: () => {
      const text = partText(slot, mounted()[slot]);
      return detail ? { ...text, detail: detail() } : text;
    },
    options: options(slot),
    value: () => mounted()[slot],
    choose: (name) => choosePart(slot, name as Parts[PartSlot]),
    ...page,
  });

  const oneType = () => bike().cockpit.kind === "integrated";
  const stem = slotPage("stem", { group: "cockpit" });
  const crankLength = () =>
    t.parts.cranks(millimetres(bike().params.crankLength));
  const tracked = slotPage("crankset", { group: "drivetrain" }, crankLength);
  /** Those of the groupsets which work together */
  const family = () => familyOf(road().groupset);

  return [
    {
      id: "frame",
      group: "frame",
      current: () => ({
        name: frameName(style(), bike().model),
        detail: frameDetail(bike().model),
      }),
      options: () =>
        [
          ...PRESETS.filter((p) => p.style === style()).flatMap(
            ({ model }) => model ?? [],
          ),
          "custom" as const,
        ].map((model) => ({
          value: model,
          name: frameName(style(), model),
          detail: frameDetail(model),
        })),
      value: () => bike().model,
      choose: (model) => chooseFrame(model as BikeState["model"]),
      note: () => t.parts.notes.frame,
    },
    slotPage(
      "bar",
      { group: "cockpit", help: () => t.about.cockpit.kind },
      () => barDetail(mounted().bar, bike().cockpit),
    ),
    {
      ...stem,
      current: () => {
        if (oneType()) return { name: t.parts.names.onePiece };
        const { stemLength, stemAngle } = bike().cockpit;
        return {
          ...stem.current(),
          detail: `${stemLength} mm, ${millimetres(stemAngle)}°`,
        };
      },
      options: () => (oneType() ? [] : stem.options!()),
      note: () => (oneType() ? t.parts.notes.stem : ""),
    },
    slotPage(
      "saddle",
      { group: "seat", note: () => t.parts.notes.saddle },
      () => t.parts.saddleHeight(saddleHeight()),
    ),
    slotPage("seatpost", { group: "seat" }),
    slotPage(
      "wheels",
      {
        group: "wheels",
        note: () => (style() === "road" ? t.parts.notes.wheels : ""),
      },
      () => t.parts.tires(millimetres(bike().params.tireWidth)),
    ),
    {
      id: "gear",
      group: "drivetrain",
      only: "track",
      current: () => ({
        name: t.parts.gear(state().chainring, state().sprocket),
        detail: t.parts.chain(state().links),
      }),
    },
    {
      id: "groupset",
      group: "drivetrain",
      only: "road",
      current: () => {
        const groupset = findGroupset(road().groupset);
        const detail = t.parts[SHIFTING[groupset.control]];
        return { name: groupset.name, detail };
      },
      options: () =>
        GROUPSETS.map(({ id, name, control }) => ({
          value: id,
          name,
          detail: t.parts[SHIFTING[control]],
        })),
      value: () => road().groupset,
      choose: (groupset) =>
        chooseRoad((road) => {
          delete road.crankset;
          delete road.derailleur;
          Object.assign(road, { groupset, ...findGroupset(groupset).usual });
          road.ring = 1;
        }),
      note: () => t.parts.notes.groupset,
      help: () => t.about.controls.groupset,
    },
    {
      ...tracked,
      current: () => {
        if (style() === "track") return tracked.current();
        const crankset = findGroupset(road().crankset ?? road().groupset);
        const rings = roadParts(road()).chainrings.map(({ teeth }) => teeth);
        return {
          name: `${shortName(crankset)}, ${teethOf(rings)}`,
          detail: crankLength(),
        };
      },
      options: () => {
        if (style() === "track") return tracked.options!();
        return family().map((g) => ({
          value: g.id,
          name: shortName(g),
          detail: g.chainrings.map(teethOf).join(" · "),
          own: g.id === road().groupset,
        }));
      },
      value: () =>
        style() === "track"
          ? tracked.value!()
          : (road().crankset ?? road().groupset),
      choose: (id) => {
        if (style() === "track") return tracked.choose!(id);
        chooseRoad((road) => {
          const teeth = roadParts(road).chainrings.map(({ teeth }) => teeth);
          const { chainrings, usual } = findGroupset(id);
          // The same chainrings, when it has them
          const same = chainrings.findIndex(
            (rings) => rings.join() === teeth.join(),
          );
          road.rings = same < 0 ? usual.rings : same;
          if (id === road.groupset) delete road.crankset;
          else road.crankset = id;
        });
      },
      note: () => (style() === "road" ? t.parts.notes.family : ""),
    },
    {
      id: "cassette",
      group: "drivetrain",
      only: "road",
      current: () => ({
        name: road().cassette,
        detail: t.parts.cogs(roadParts(road()).cassette.length),
      }),
      options: () =>
        cassettesOf(road().groupset).map(([name, teeth]) => ({
          value: name,
          name,
          detail: t.parts.cogs(teeth.length),
          own: name === findGroupset(road().groupset).usual.cassette,
          ...(!fitsDerailleur(road(), teeth) && {
            reason: t.parts.reasons.bigCog,
          }),
        })),
      value: () => road().cassette,
      choose: (cassette) => chooseRoad((road) => (road.cassette = cassette)),
      help: () => t.about.controls.cassette,
    },
    {
      id: "derailleur",
      group: "drivetrain",
      only: "road",
      current: () => {
        const derailleur = findGroupset(road().derailleur ?? road().groupset);
        return {
          name: shortName(derailleur),
          detail: t.parts.biggestCog(maxCogOf(derailleur)),
        };
      },
      options: () => {
        const cogs = roadParts(road()).cassette.map(({ teeth }) => teeth);
        return family().map((g) => ({
          value: g.id,
          name: shortName(g),
          detail: t.parts.biggestCog(maxCogOf(g)),
          own: g.id === road().groupset,
          ...(!fitsDerailleur({ groupset: g.id }, cogs) && {
            reason: t.parts.reasons.smallCage,
          }),
        }));
      },
      value: () => road().derailleur ?? road().groupset,
      choose: (id) =>
        chooseRoad((road) => {
          if (id === road.groupset) delete road.derailleur;
          else road.derailleur = id;
        }),
      note: () => t.parts.notes.family,
    },
    slotPage("pedals", { group: "drivetrain" }),
  ];
}

const SHIFTING = {
  cable: "cable",
  wire: "electronic",
  wireless: "wireless",
} as const;
