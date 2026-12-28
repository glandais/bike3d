/** The texts of the site. The numbers come already written: see decimal() */
export const en = {
  settings: "Settings",
  bike: "Bike",
  track: "Track",
  road: "Road",
  share: "Share",
  shareTitle: "Copy a link to this bike",
  toggleSettings: "Toggle settings",
  bikeModel: "Bike model",
  drivetrain: "Drivetrain",
  geometry: "Geometry",
  display: "Display",
  tighten: "Tighten",
  reset: "Reset",
  language: "Language",
  close: "Close",
  linkCopied: "Link copied",
  copyAddress: "Copy the address of this page to share it",

  views: {
    title: "Views",
    bike: "3/4",
    side: "Side",
    front: "Front",
    rear: "Rear",
    top: "Top",
    drivetrain: "Drivetrain",
    sprocket: "Sprocket",
    derailleur: "Derailleur",
  },

  gears: {
    title: "Gears",
    front: "Front",
    rear: "Rear",
    easier: "Easier",
    easierTitle: "Easier gear (down arrow)",
    harder: "Harder",
    harderTitle: "Harder gear (up arrow)",
  },

  units: {
    rpm: "rpm",
    percent: (v: string) => `${v}%`,
    teeth: (n: number) => `${n}T`,
  },

  presets: {
    custom: { track: "Custom track bike", road: "Custom road bike" },
    modified: (name: string) => `${name}, modified`,
    kinds: {
      velodrome: "velodrome",
      aluminium: "aluminium",
      street: "street",
      steel: "steel",
      allRound: "all-round",
      race: "race",
      aero: "aero",
      endurance: "endurance",
      climbing: "climbing",
    },
  },

  controls: {
    cadence: "Cadence",
    time: "Time",
    chainring: "Chainring",
    sprocket: "Sprocket",
    groupset: "Groupset",
    chainrings: "Chainrings",
    cassette: "Cassette",
    cassetteOption: (name: string, cogs: number) => `${name} (${cogs} cogs)`,
    links: "Chain links",
    wear: "Chain wear",
    wheel: "Wheel in the track ends",
    slotFront: "Chainstay, front of the track ends",
    slotRear: "Chainstay, rear of the track ends",
    paused: "Paused",
    followPin: "Follow a pin of the chain",
    debug: "Chain load and geometry lines",
    frame: "Frame",
    wheels: "Wheels",
    paint: "Paint",
  },

  dimensions: {
    chainStay: "Chainstay",
    stack: "Stack",
    reach: "Reach",
    bbDrop: "Bottom bracket drop",
    seattubeCT: "Seat tube (C-T)",
    seattubeAngle: "Seat tube angle",
    headtubeAngle: "Head tube angle",
    forkLength: "Fork length, straight line",
    forkOffset: "Fork offset",
    lowerHeadset: "Lower headset cup",
    tireWidth: "Mounted tire width",
    crankLength: "Crank length",
  },

  values: {
    wheelbase: "Wheelbase",
    frontCenter: "Front center",
    trail: "Trail",
    headTube: "Head tube",
    effectiveTopTube: "Effective top tube",
    bbHeight: "Bottom bracket height",
  },

  warnings: {
    headTube: (length: number, drawn: number) =>
      `Head tube too short (${length}mm), drawn with ${drawn}mm`,
    fork: "Fork too short: the front tire hits the crown",
    seatTube: "Rear tire would hit a straight seat tube",
    downTube: "Front tire hits the down tube",
    trail: "Negative trail: the steering is unstable",
    pedals: "Low pedals: they may hit the ground in corners",
    seatTubeHeight: "Seat tube much higher than the head tube",
  },

  /** The DXF drawing, and the menu which makes the files */
  drawing: {
    title: "Export",
    geometry: "Dimensions of the geometry",
    sizes: "Overall sizes",
    download: "2D drawing (.dxf)",
    model: "3D model (.glb)",
    working: "Preparing…",
    failed: "The file could not be made",
    stack: "Stack",
    reach: "Reach",
    chainStay: "Chainstay",
    bbDrop: "BB drop",
    bbHeight: "BB height",
    seattubeCT: "Seat tube C-T",
    headTube: "Head tube",
    effectiveTopTube: "Effective top tube",
    forkLength: "Fork",
    forkOffset: "Offset",
    trail: "Trail",
    wheelbase: "Wheelbase",
    frontCenter: "Front center",
    crankLength: "Crank",
    chainLine: "Chain line",
    length: "Length",
    height: "Height",
    width: "Width",
    wheel: "Wheel",
    saddle: "Saddle height",
    tire: "Tire",
    bar: "Cockpit",
    pedals: "Pedals",
    notes: [
      "Dimensions in mm, model at 1:1",
      "First-angle projection",
      "Texts sized for a print at 1:5",
    ],
  },

  /** Below the drivetrain: the state of the chain, then how to tighten it */
  fit: {
    good: "Chain well tensioned",
    short: "Chain too short",
    loose: "Chain loose",
    withLinks: (links: number, chainstay: string) =>
      `, tight with ${links} links at ${chainstay} mm`,
    at: (chainstay: string) => `, tight at ${chainstay} mm`,
    outside: (chainstay: string) =>
      `: needs ${chainstay} mm, out of the track ends`,
  },

  hud: {
    chainShort: "Chain too short for this chainstay",
    tensions: (upper: number, lower: number) =>
      `Chain: ${upper} N above, ${lower} N below`,
    chainLoose: "Chain too loose, it could come off",
    skids: (single: number, both: number) =>
      `Skid patches: ${single}, ${both} with both feet`,
    shifting: "shifting",
    rubbing: "The chain rubs the big chainring",
    gearLoose: "Chain too long for this gear",
    gearShort: "Chain too short for this gear",
  },

  debug: {
    links: (links: number) => `Chain links: ${links}`,
    chain: (status: "ok" | "loose" | "short", slack: string) =>
      `Chain: ${status}, slack ${slack} mm`,
    upperRun: (force: string) => `Upper run: ${force} N`,
    lowerRun: (force: string) => `Lower run: ${force} N`,
    crank: (rpm: string, torque: string) => `Crank: ${rpm} rpm, ${torque} N m`,
    simulated: (time: string) => `Simulated: ${time} s`,
    lastDraw: (duration: string) => `Last draw: ${duration} ms`,
    fps: (fps: string) => `FPS: ${fps}`,
  },

  finder: {
    title: "Chainring finder",
    intro:
      "Several gears with a single chain: change the chainring or the " +
      "sprocket, slide the wheel in its slot, and ride.",
    criteria: "Your bike and your wishes",
    ranges: {
      cs: "Chainstay, both ends of the slot (mm)",
      ratio: "Gear ratios you want",
      cog: "Sprocket teeth",
      chainring: "Chainring teeth",
      chainLinks: "Chain length (links)",
    },
    min: "min",
    max: "max",
    to: "to",
    wear: "Chain changed at a wear of (%)",
    count: "Chainrings, at most",
    halfLink: "Accept a half link",
    find: "Find",
    reversed: (names: string) => `The minimum is above the maximum: ${names}`,
    nothing: "Nothing fits. Try wider ranges.",
    sortBy: "Sort by",
    orders: {
      best: "Best overall",
      gears: "Most gears",
      parts: "Fewest parts to buy",
      skids: "Kindest to tires",
    },
    sets: (n: number) => `${n} ${n === 1 ? "set" : "sets"} of parts`,
    more: "Show more",
    oneGear: (ratio: string) => `1 gear: ${ratio}`,
    gears: (n: number, from: string, to: string) =>
      `${n} gears, from ${from} to ${to}`,
    parts: (rings: number[], sprockets: number[], links: number) =>
      `Chainring${rings.length > 1 ? "s" : ""} ${rings.join(" + ")} · ` +
      `sprocket${sprockets.length > 1 ? "s" : ""} ${sprockets.join(", ")} · ` +
      `chain of ${links} links${links % 2 ? " (with a half link)" : ""}`,
    others: "These also fit, outside the ratios you want:",
    apply: "Put it on the bike",
    gear: (ratio: string, development: string, speed: string, rpm: number) =>
      `${ratio} · ${development} m per turn · ${speed} km/h at ${rpm} rpm`,
    sameFoot: (patches: number) => `${patches} with the same foot forward`,
    axle: (fresh: string, worn: string) =>
      `Axle ${fresh} mm from the front, ${worn} with a worn chain`,
  },

  ratios: {
    veryLight: "Very light",
    light: "Light, hills",
    allRound: "All-round",
    fast: "Fast, flat roads",
    big: "Big, track",
    huge: "Huge",
  },

  skids: {
    spots: (n: number) => (n === 1 ? "1 skid spot" : `${n} skid spots`),
    bad: (spots: string) => `${spots}: eats tires`,
    good: (spots: string) => `${spots}: kind to tires`,
  },

  remarks: {
    single: "A single gear",
    covers: "Covers all the gears you asked for",
    noLighter: (ratio: string) => `Nothing lighter than ${ratio}`,
    noBigger: (ratio: string) => `Nothing bigger than ${ratio}`,
    jump: (from: string, to: string) => `Big jump between ${from} and ${to}`,
    regular: "Regular steps between the gears",
    twins: "Two gears are the same",
    severalTwins: "Several gears are the same",
    reusable: "Few sprockets to buy: they work with several chainrings",
    kind: "Every gear is kind to tires when skidding",
    harsh: (gears: string) => `Skidding eats tires with ${gears}`,
  },
};
