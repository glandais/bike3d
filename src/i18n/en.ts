import type { CockpitSize } from "../cockpit.ts";
import type { GeometryParams } from "../geometry.ts";
import type { Hands, Position } from "../rider.ts";

/** The help of a field */
export interface Explanation {
  text: string;
  /** What happens when the value goes up, then down */
  more?: string;
  less?: string;
  /** On real bikes */
  usual?: string;
}

/** Of a dimension: what it does to the bike has to be told */
type Effect = Explanation & Required<Pick<Explanation, "more" | "less">>;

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
  geometry: "Geometry",
  display: "Display",
  simulation: "Simulation",
  chainTension: "Chain tension",
  tighten: "Tighten",
  reset: "Reset everything",
  resetDone: "Back to the default bike",
  undo: "Undo",
  redo: "Redo",
  /** What takes time, and what is computed meanwhile */
  progress: {
    firstBike: "Building the bike…",
    bike: "Building the new bike…",
    size: "Changing the size of the bike…",
    drawing: "Making the drawing…",
    model: "Making the 3D model…",
    surfaces: "Surfaces of the frame",
    shaders: "Light and materials",
    view: (view: string) => `Visible lines, view: ${view}`,
    collect: "Shapes of the parts",
    write: "Writing the file",
    parts: {
      frame: "Frame and its decals",
      seatpost: "Seatpost",
      rearPads: "Brake pads",
      rearAxle: "Rear axle",
      cockpit: "Handlebar and stem",
      cables: "Cables and hoses",
      saddle: "Saddle",
      frontWheel: "Front wheel",
      rearWheel: "Rear wheel",
      crankset: "Crankset",
      sprocket: "Sprockets",
      pedals: "Pedals",
      rearDerailleur: "Rear derailleur",
      frontDerailleur: "Front derailleur",
    },
  },
  noWebgl: "The bike cannot be shown: this browser has no WebGL 2.",
  language: "Language",
  close: "Close",
  linkCopied: "Link copied",
  copyAddress: "Copy the address of this page to share it",
  wrongLink: "This link does not describe a bike",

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
    chain: "Chain",
    chainTitle: "Follow a link of the chain",
  },

  /** Of the settings of the geometry */
  groups: {
    frame: "Frame",
    rear: "Rear end",
    fork: "Fork",
    values: "Resulting values",
  },

  playback: { title: "Animation", play: "Play (P)", pause: "Pause (P)" },

  help: {
    title: "Help and shortcuts",
    rows: [
      ["Drag", "Turn around the bike"],
      ["Wheel or pinch", "Zoom"],
      ["Right button or two fingers", "Move the view"],
      ["Double click", "Turn around this point"],
      ["1 to 8", "Views, in their order"],
      ["P or Space", "Pause and play"],
      ["↑ ↓", "Harder, easier gear (road)"],
      ["← →", "Small, big chainring (road)"],
      ["C", "Photos and videos; Esc to leave"],
      ["Ctrl + Z", "Undo; with Shift, redo"],
      ["Click on a value", "Write it exactly"],
      ["?", "This help"],
    ] as [keys: string, action: string][],
  },

  /** The mode which makes images of the bike */
  shooting: {
    title: "Photos and videos",
    open: "Photos and videos (C)",
    leave: "Leave (Esc)",
    photo: "Photo",
    film: "Video",
    format: "Format",
    size: "Size",
    camera: "Camera",
    cameras: { turn: "Whole turn", free: "By hand" },
    duration: "Duration",
    seconds: (s: number) => `${s} s`,
    take: "Take the photo",
    record: "Record",
    stop: "Stop",
    stopAfter: (s: number) => `Stop · ${s} s`,
    exposing: "Taking the photo…",
    failed: "The image could not be made: try a smaller size",
  },

  explain: {
    title: (field: string) => `Help: ${field}`,
    more: "Higher",
    less: "Lower",
    usual: "Usual values",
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
    details: (size: string, year: number, kind: string) =>
      `Size ${size} · ${year} · ${kind}`,
    restore: "Restore the original",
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

  /** The configurator: each part among the ones which fit */
  parts: {
    title: "Parts",
    list: "All the parts",
    settings: "Settings",
    own: "original",
    misfits: (n: number) => `${n} ${n === 1 ? "does" : "do"} not fit`,
    /** Of the rows; a page has the same title */
    slots: {
      frame: "Frame and fork",
      stem: "Stem",
      bar: "Handlebar",
      seatpost: "Seatpost",
      saddle: "Saddle",
      wheels: "Wheels and tires",
      gear: "Gear and chain",
      groupset: "Groupset",
      crankset: "Crankset",
      cassette: "Cassette",
      derailleur: "Rear derailleur",
      pedals: "Pedals",
    },
    /** Parts of the custom bikes */
    custom: { track: "Bike3d Track", road: "Bike3d Road" },
    names: {
      flat: "Flat bar",
      integrated: "One piece, carbon",
      power: "Specialized Power",
      aerofly: "S-Works Aerofly II",
      onePiece: "In one piece with the bar",
    },
    wheels: {
      classic: "Classic, 32 spokes",
      carbon: "Carbon, deep rims",
      disc: "Carbon, for disc brakes",
      rim: "Carbon, for rim brakes",
    },
    cranksets: {
      classic: "Classic, five arms",
      solid: "Solid disc, milled arms",
    },
    pedals: {
      toeclips: "Toe clips and straps",
      clipless: "Clipless, road (SPD-SL)",
      spd: "Clipless, gravel and MTB (SPD)",
    },
    frameDetail: "Geometry to draw yourself",
    stems: {
      own: "Made for its own frame",
      quill: "Quill, goes into the steerer",
      threadless: "Clamped on the steerer",
    },
    drops: (width: number, reach: number) =>
      `Road · ${width} mm · reach ${reach} mm`,
    trackDrops: (width: number, reach: number) =>
      `Track · ${width} mm · reach ${reach} mm`,
    flat: (width: number) => `Flat · ${width} mm`,
    onePiece: (width: number) => `Stem and bar · ${width} mm`,
    posts: { round: "27.2 mm", own: "Shape of its frame" },
    setback: (mm: number) => (mm ? `setback ${mm} mm` : "no setback"),
    saddleHeight: (mm: number) => `Set at ${mm} mm`,
    tires: (mm: string) => `${mm} mm tires`,
    cranks: (mm: string) => `${mm} mm cranks`,
    gear: (ring: number, cog: number) => `${ring} × ${cog}`,
    chain: (links: number) => `Chain of ${links} links`,
    cogs: (n: number) => `${n} cogs`,
    biggestCog: (teeth: number) => `Up to a cog of ${teeth} teeth`,
    electronic: "Electronic shifting",
    wireless: "Wireless shifting",
    cable: "Cable shifting",
    /** Why a part cannot be put on this bike */
    reasons: {
      quillFrame: "This fork needs a quill stem",
      ownStem: "This frame only takes its own stem",
      otherStem: "Made for the steerer of another frame",
      thinClamp: "The clamp of the stem has another diameter",
      ownBar: "The stem of this frame only holds its own type of bar",
      outsideCables: "The cables of this frame cannot go through it",
      noLevers: "It has no brake levers, which this bike needs",
      noShifters: "It has no shifters",
      ownPost: "The seat tube of this frame has its own shape",
      otherPost: "Made for the seat tube of another frame",
      noBrakeTrack: "No braking surface for the rim brakes of this bike",
      bigCog: "Its biggest cog is too big for the rear derailleur",
      smallCage: "It does not accept the biggest cog of the cassette",
    },
    notes: {
      frame:
        "Its geometry and its paint come with it. The other parts stay when they fit.",
      wheels: "They follow the brakes of the frame.",
      stem: "The bar and the stem are a single part. Choose another handlebar to choose a stem.",
      saddle: "Every saddle fits: they all have the same rails.",
      groupset:
        "Levers, brakes, front derailleur and chain. It also changes the crankset, the cassette and the rear derailleur.",
      family: "Only the parts made for this groupset fit together.",
    },
    replaced: (names: string[]) => `Did not fit, replaced: ${names.join(", ")}`,
    editGeometry: "Change its geometry",
  },

  controls: {
    effort: "Effort",
    efforts: { cadence: "Cadence", power: "Power and slope" },
    autoShift: "Automatic shifting",
    cadence: "Cadence",
    power: "Power",
    grade: "Slope",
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

  saddle: { height: "Saddle height" },

  rider: {
    title: "Rider",
    shown: "Rider on the bike",
    failed: "The rider could not be loaded",
    position: "Position",
    ownPosition: "Your own",
    positions: {
      touring: "Touring, upright",
      courier: "Courier, very upright",
      endurance: "Endurance",
      sport: "Sport",
      drops: "In the drops",
      aero: "Aero, level forearms",
      paws: "Aero, forearms on the bar",
    } satisfies Record<Position, string> as Record<Position, string>,
    hands: "Hands",
    places: {
      tops: "On the tops",
      hoods: "On the hoods",
      level: "On the hoods, level forearms",
      drops: "In the drops",
      paws: "Forearms on the tops",
    } satisfies Record<Hands, string> as Record<Hands, string>,
    flatHands: {
      tops: "Close to the stem",
      hoods: "On the grips",
      level: "On the grips, level forearms",
      drops: "On the grips, as low as in drops",
      paws: "Forearms on the bar",
    } satisfies Record<Hands, string> as Record<Hands, string>,
    lean: "Wanted angle of the trunk",
    fitted: "Height which suits the saddle",
    height: "Height of the rider",
    results: "Resulting posture",
    angles: {
      height: "Height",
      trunk: "Trunk, from the ground",
      elbow: "Bend of the elbows",
      knee: "Bend of the knees",
    },
  },

  /** Stem and handlebar */
  cockpit: {
    spacers: "Spacers under the stem",
    stemLength: "Stem length",
    stemAngle: "Stem angle",
    barWidth: "Bar width",
    barReach: "Bar reach",
    barFlare: "Bar flare",
    /** What the bike does not accept */
    notes: {
      quill:
        "Quill stem, which goes into the steerer: no spacers, and no one-piece cockpit.",
      own: "This stem only fits this frame: it is made in 6 and 12°, from 80 to 140 mm, for a drop bar.",
      outside:
        "The brake cables stay outside of the frame: no one-piece cockpit.",
      integrated:
        "Stem and bar are a single part: the angle cannot be changed, and any hose is hidden inside.",
    },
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
    hint: "At 1:1 in mm, for CAD programs",
    make: "Download the drawing",
    model: "3D model (.glb)",
    modelHint: "The bike as it is shown, with its materials",
    makeModel: "Download the model",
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
    gear: "Gear",
    ratio: "Ratio",
    development: "Development",
    tensions: "Chain, top / bottom",
    chainLoose: "Chain too loose, it could come off",
    skids: "Skid patches",
    skidPatches: (single: number, both: number) =>
      single === both ? String(both) : `${single}, both feet ${both}`,
    rubbing: "The chain rubs the big chainring",
    gearLoose: "Chain too long for this gear",
    gearShort: "Chain too short for this gear",
    hardGear: "Gear too hard for this power",
    stalled: "Gear too hard for this slope: the bike has stopped",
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
    results: "Results",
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

  /** What the fields are, and for the geometry how the bike then behaves */
  about: {
    preset: {
      text: "A real bike, from its published chart. It replaces the geometry, the drivetrain and the look of the bike. Once a dimension is changed, the bike is marked as modified.",
    },
    fit: {
      text: "Compares the length of the chain with the distance between the bottom bracket and the rear axle. Too loose, the chain can come off, which is dangerous on a fixed gear; too tight, it wears the bearings. “Tighten” moves the wheel in the track ends, and changes the number of links when that is not enough.",
    },
    controls: {
      effort: {
        text: "Either the legs hold a cadence on a flat road, whatever it takes, or they give a power on a slope: the speed and the cadence then come from the gear, the weight, the air and the tires. A bike has inertia: a change takes up to a minute to settle.",
      },
      autoShift: {
        text: "Shifts to keep between 70 and 100 rpm. Choosing a gear turns it off.",
      },
      power: {
        text: "What the legs give at most. They cannot push above 115 rpm: in a descent a road bike then freewheels, while on a fixed gear they hold back the bike. At a very low cadence, their strength is the limit.",
        usual: "100 to 250 W for hours, 1000 W for a few seconds",
      },
      grade: {
        text: "Height gained for 100 m of road, negative in a descent. The rider and the bike weigh about 80 kg. The bike stays drawn on a flat floor.",
        usual: "5 to 8% in a long pass, over 10% in a steep wall",
      },
      cadence: {
        text: "Turns of the cranks per minute. Below zero, the rider pedals backwards: a fixed gear then rides backwards, while a road bike freewheels.",
        usual: "80 to 100 rpm on the road, well over 120 in a track sprint",
      },
      time: {
        text: "Speed of the animation. In slow motion, you can see how the chain meets the teeth or how a gear shifts. The cadence and the speed of the bike stay the same.",
      },
      chainring: {
        text: "Number of teeth at the cranks. With the sprocket, it sets the gear. The chain then has to be tightened again.",
        more: "harder gear: more distance per turn of the cranks, but more effort to start and to climb",
        less: "easier gear: better starts and climbs, but the legs spin faster at the same speed",
      },
      sprocket: {
        text: "Number of teeth at the rear wheel. One tooth here changes the gear about as much as three on the chainring.",
        more: "easier gear, and less wear, as the load is shared by more teeth",
        less: "harder gear, and faster wear of the teeth and the chain",
      },
      groupset: {
        text: "Family of parts made to work together: cranks, derailleurs, cassette and chain. It sets the number of gears, and which chainrings and cassettes can be chosen.",
      },
      chainrings: {
        text: "Number of teeth of the chainrings, the biggest first. Big ones suit fast riding on the flat, small ones long climbs. With a single chainring there is no front derailleur, but the steps between the gears are bigger or the range is narrower.",
      },
      cassette: {
        text: "Teeth of the smallest and of the biggest sprocket. A big last sprocket makes climbs easier. A wide range also makes bigger steps between the gears, so it is harder to keep the same cadence.",
      },
      links: {
        text: "Length of the chain. A link is half an inch, 12.7 mm. Two links more move the wheel back by about 12.7 mm. An odd number needs a half link.",
      },
      wear: {
        text: "How much longer the chain has become as its pins wear: at 1%, 100 mm measure 101. A worn chain gets loose, so the wheel has to move back, and it wears the teeth.",
        usual: "a chain is replaced between 0.5 and 0.75%",
      },
      wheel: {
        text: "Distance from the bottom bracket to the rear axle, which slides in the track ends. Without a derailleur, this is what tightens the chain: a few tenths of a millimetre are enough.",
        more: "tighter chain; the wheelbase grows, the bike is a bit more stable",
        less: "looser chain; the rear wheel tucks in, the bike is a bit livelier",
      },
      slotFront: {
        text: "Shortest chainstay the frame allows, with the axle at the front of the track ends.",
        more: "the wheel cannot come as close: a calmer bike, with more room for the tire",
        less: "a shorter, livelier rear end is possible, but the tire comes close to the seat tube",
      },
      slotRear: {
        text: "Longest chainstay the frame allows, with the axle at the rear of the track ends. The distance between both ends is the room to tighten the chain.",
        more: "more gears fit with the same chain, and its wear can be taken up for longer",
        less: "fewer gears fit without changing the length of the chain",
      },
      debug: {
        text: "Colors each link by the force it carries, marks one of them, and draws the lines of the geometry. Values of the simulation are added below the speed.",
      },
    },
    dimensions: {
      chainStay: {
        text: "Distance from the bottom bracket to the rear axle.",
        more: "longer wheelbase: more stable and more comfortable, straighter chain, room for wide tires, but slower to react",
        less: "the rear wheel is tucked under the rider: livelier bike and better grip when climbing, but more nervous",
        usual: "405 to 415 mm on a race bike, 420 mm and more for endurance",
      },
      stack: {
        text: "Height of the top of the head tube above the bottom bracket. With the reach, it tells the real size of a frame.",
        more: "higher handlebar: upright position, easier on the back and the neck, but more drag and less weight on the front wheel",
        less: "lower handlebar: aerodynamic position with more weight on the front wheel, which asks for flexibility",
        usual:
          "stack ÷ reach: about 1.4 for racing, 1.5 and more for endurance, 1.25 to 1.4 on the track",
      },
      reach: {
        text: "Horizontal distance from the bottom bracket to the top of the head tube. It is the length of the bike when standing on the pedals.",
        more: "stretched position; the front wheel goes forward: more stable at speed, less risk of touching it with the toes, but less agile",
        less: "compact position; shorter wheelbase: more agile, but the toes may touch the front wheel",
        usual: "380 to 410 mm in medium sizes",
      },
      bbDrop: {
        text: "Height of the wheel axles above the bottom bracket.",
        more: "lower center of gravity: the bike feels planted and stable in corners, but the pedals are closer to the ground",
        less: "higher bottom bracket: more room to pedal in corners, which matters on a fixed gear or a banked track, but the bike feels perched",
        usual: "about 70 mm on the road, 50 to 60 mm on the track",
      },
      seattubeCT: {
        text: "Length of the seat tube, from the center of the bottom bracket to its top (C-T). It hardly changes the handling: the stack and the reach tell more about the size.",
        more: "less seatpost comes out: a stiffer seat, and less room to lower the saddle",
        less: "more seatpost comes out: it bends more and filters the bumps, and the frame is lighter and easier to straddle",
      },
      seattubeAngle: {
        text: "Angle of the seat tube with the ground. It places the saddle behind the bottom bracket.",
        more: "the saddle moves forward: open hips and more weight on the front, good for aerodynamic positions and sprints, but the arms carry more",
        less: "the saddle moves back: more weight on the rear wheel and relaxed arms, comfortable on long rides, but the hips are more closed",
        usual: "73 to 74.5° on the road, up to 76° on the track",
      },
      headtubeAngle: {
        text: "Angle of the steering axis with the ground. One of the strongest settings of the handling: one degree changes the trail by about 6 mm.",
        more: "steeper: less trail and a shorter wheelbase, so a quick and precise steering, nervous at high speed",
        less: "slacker: more trail and a longer wheelbase, so a stable bike in descents, slower to turn and heavier to steer at low speed",
        usual: "71 to 74° on the road, 73 to 75° on the track",
      },
      forkLength: {
        text: "Distance from the front axle to the crown race of the fork, in a straight line. Here the stack and the angles stay the same, so only the head tube changes. On a real frame, a longer fork would lift the front: slacker angles and more trail.",
        more: "more room for the tire, and a shorter head tube",
        less: "shorter, stiffer fork and a longer head tube, but the tire comes close to the crown",
        usual:
          "365 to 375 mm with rim brakes, up to 395 mm with discs and wide tires",
      },
      forkOffset: {
        text: "Distance from the front axle to the steering axis, also called rake. One more millimetre removes about 1 mm of trail.",
        more: "less trail: lighter and quicker steering; the wheel goes forward, away from the toes",
        less: "more trail: the steering holds its line better, but needs more effort; the wheel comes closer to the toes",
        usual: "43 to 53 mm on the road, 30 to 45 mm on the track",
      },
      lowerHeadset: {
        text: "Height of the lower headset cup, between the fork and the head tube. Here the stack and the angles stay the same, so the handling does not change.",
        more: "external cup: the head tube is shorter",
        less: "headset integrated into the frame: the head tube goes down to the fork",
        usual: "0 to 2 mm when integrated, 8 to 13 mm when external",
      },
      tireWidth: {
        text: "Real width of the tire on its rim, often different from the one which is written on it. The wheel also gets bigger: the bottom bracket rises, and the development and the trail grow slightly.",
        more: "lower pressure: more comfort and grip, faster on rough roads, but heavier and with more drag",
        less: "lighter and more aerodynamic on a smooth surface, but harsher and with less grip",
        usual: "23 mm on the track, 25 to 32 mm on the road",
      },
      crankLength: {
        text: "Distance from the bottom bracket to the axle of the pedal.",
        more: "more leverage at low cadence, but the knees and the hips bend more, and the pedal comes closer to the ground and to the front wheel",
        less: "easier to spin fast and to stay low, with more room in corners, but more force on the pedal for the same torque",
        usual:
          "165 to 175 mm, depending on the length of the legs; often 165 mm on the track",
      },
    } satisfies Record<keyof GeometryParams, Effect>,
    rider: {
      shown: {
        text: "A cyclist who sits on the saddle, holds the bar and pedals. When a dimension changes, the position adapts. The body comes from MHR, the model of Meta, through Human Lab; this person does not exist. It is in the photos, the videos and the 3D model, but not in the 2D drawing.",
      },
      position: {
        text: "Usual positions, each with a place for the hands and an angle of the trunk. The lower the trunk, the less air it stops: in one wind tunnel test at 40 km/h, 318 W on the tops, 272 W in the drops and 235 W on the hoods with level forearms. The numbers change a lot from a rider to another.",
      },
      hands: {
        text: "A drop bar has several places. The tops are the most upright one. On the hoods, the brakes are under the fingers; with level forearms, the arms hide behind the hands. The drops are lower, and brake harder. Forearms on the tops: nothing holds the bar firmly, and the UCI has banned it in road races since 2021. Without brake levers, the hands hold the bends instead of the hoods.",
      },
      lean: {
        text: "From the hips to the shoulders, with the ground: 90° is upright. The bar and the length of the arms limit it: the angle which is reached is below.",
        more: "upright trunk and straighter arms: easier to breathe and to look around, but more drag",
        less: "low trunk and bent elbows: less drag, but it asks for flexible hips, and for a neck which looks up",
        usual:
          "45 to 50° on the tops, about 37° on the hoods, 25 to 30° in the drops",
      },
      fitted: {
        text: "The rider has the height for which the saddle is well set, about 2.4 × its height. Otherwise you choose the height, and see what the saddle does to the knees.",
      },
      height: {
        text: "With usual proportions. It stays close to the one which suits the saddle, or the feet would not reach the pedals.",
        more: "legs more bent, and a trunk which is longer for the same bike",
        less: "legs more stretched, and a bar which is further away",
      },
      angles: {
        height: {
          text: "The one of the rider who is drawn.",
        },
        trunk: {
          text: "Angle which is reached, from the hips to the shoulders.",
        },
        elbow: {
          text: "0° is a straight arm.",
          usual: "10 to 30° when relaxed, about 90° with level forearms",
        },
        knee: {
          text: "Least and greatest bend over a turn of the cranks; 0° is a straight leg. The least one tells whether the saddle is at the right height.",
          usual: "25 to 40° when the pedal is at its lowest",
        },
      },
    },
    saddle: {
      height: {
        text: "Distance from the center of the bottom bracket to the top of the saddle, along the seat tube. It is set for the legs of the rider, not for the bike: with the pedal at its lowest, the knee stays slightly bent. The seat tube limits how low the saddle can go.",
        more: "legs more stretched: less load on the front of the knees, but too high, the hips rock and the back of the knees suffers; the saddle also moves back, and the handlebar seems lower",
        less: "knees more bent: easier to put a foot on the ground, but the thighs get tired sooner, and too low, the front of the knees suffers",
        usual: "about 0.88 × the inseam, so 700 to 760 mm for 80 to 86 cm",
      },
    } satisfies Record<string, Effect>,
    cockpit: {
      kind: {
        text: "A drop bar gives several positions for the hands, a flat bar a single upright one with the brakes always at hand. In one piece of carbon, the stem and the bar are lighter and more aerodynamic, but nothing can be adjusted without changing the whole part. Each bike only offers what its frame accepts.",
      },
      spacers: {
        text: "Height of the rings between the headset and the stem.",
        more: "higher handlebar, a bit closer to the rider: more comfortable, but more drag, and the steerer bends more",
        less: "lower handlebar, a bit further: aerodynamic, but asks for flexibility",
        usual: "0 to 30 mm with a carbon steerer",
      },
      stemLength: {
        text: "Distance from the steerer to the middle of the bar, along the stem.",
        more: "stretched position with more weight on the front wheel; the steering feels calmer",
        less: "compact position; the steering feels quicker",
        usual: "90 to 120 mm on the road, 50 to 90 mm with a flat bar",
      },
      stemAngle: {
        text: "Angle of the stem with the square to the steerer. As this one leans backwards, a stem of −17° is about horizontal. Many stems can be turned over: −6° then becomes +6°.",
        more: "higher handlebar, a bit closer: upright position",
        less: "lower handlebar: aerodynamic position",
        usual: "−6 to −8° on the road, down to −17° and less on the track",
      },
      barWidth: {
        text: "On a drop bar, distance between the levers, or between the bends without levers, from middle to middle. On a flat bar, distance from end to end.",
        more: "more leverage and control, and an open chest, but more drag",
        less: "more aerodynamic, and easier in a bunch or in traffic, but a livelier steering",
        usual: "380 to 440 mm for a drop bar, 560 to 740 mm for a flat bar",
      },
      barReach: {
        text: "Horizontal distance from the tops to the front of the bend.",
        more: "hands further on the levers, and a bigger change of position from the tops",
        less: "levers closer: a compact bar, easier for small hands and short arms",
        usual: "70 to 85 mm",
      },
      barFlare: {
        text: "Angle of the drops, which open outwards towards the bottom.",
        more: "drops wider than the levers: more control on rough ground, and more room for the wrists",
        less: "straight drops, classic and narrow",
        usual: "0 to 6° on the road, 12 to 25° for gravel",
      },
    } satisfies Record<"kind", Explanation> & Record<CockpitSize, Effect>,
    values: {
      wheelbase: {
        text: "Distance between both wheel axles. It comes from the chainstay, the reach, the head tube angle and the fork offset.",
        more: "stable in a straight line and in descents, more comfortable, but wider turns",
        less: "agile and quick to change direction, but more nervous at speed",
        usual: "960 to 1010 mm",
      },
      frontCenter: {
        text: "Distance from the bottom bracket to the front axle.",
        more: "less weight on the front wheel: reassuring in descents, and the toes stay clear of the wheel",
        less: "more weight on the front wheel: it grips and reacts well, but the toes may touch it in tight turns",
        usual: "570 to 610 mm",
      },
      trail: {
        text: "Distance on the ground from the steering axis to the contact of the front tire, which follows this axis like the wheel of a trolley. It comes from the head tube angle, the fork offset and the size of the wheel, and tells a lot about the steering.",
        more: "the steering straightens by itself: stable, easy to ride with no hands, but slower and heavier in turns",
        less: "light and quick steering, which needs more attention at speed; negative, it is unstable",
        usual: "55 to 65 mm",
      },
      headTube: {
        text: "Length of the head tube. It is what remains between the stack, the fork and the headset.",
        more: "high front end without spacers under the stem, for an upright position",
        less: "low front end for an aerodynamic position; too short, it cannot be built",
      },
      effectiveTopTube: {
        text: "Horizontal distance from the top of the head tube to the line of the seat tube. It is the length of the bike when seated, before the choice of the stem.",
        more: "stretched position on the saddle: aerodynamic, but more load on the back and the arms",
        less: "upright, relaxed position on the saddle",
        usual: "540 to 565 mm in medium sizes",
      },
      bbHeight: {
        text: "Height of the bottom bracket above the ground: radius of the wheel minus the drop of the bottom bracket.",
        more: "more room to pedal in corners, but a higher center of gravity",
        less: "planted and stable in corners, but the pedals may touch the ground",
        usual: "265 to 285 mm",
      },
    } satisfies Record<string, Effect>,
    drawing: {
      geometry: {
        text: "Adds the dimensions which makers give on their charts, such as stack, reach, angles and trail, to the side view, and the chain line to the top view.",
      },
      sizes: {
        text: "Adds the overall length, height and width of the bike, the height of the saddle, and the sizes of the wheel, the tire, the cockpit and the pedals.",
      },
    },
    hud: {
      gear: {
        text: "Teeth of the chainring and of the sprocket which are used now.",
      },
      ratio: {
        text: "Turns of the rear wheel for one turn of the cranks: teeth of the chainring divided by teeth of the sprocket.",
        more: "harder gear, faster at the same cadence",
        less: "easier gear, for starts and climbs",
        usual: "2.6 to 3 for a fixed gear in town, 3.3 and more on the track",
      },
      development: {
        text: "Distance covered for one turn of the cranks: the ratio multiplied by the circumference of the wheel with its tire. It compares gears whatever the size of the wheels.",
        usual:
          "2 to 3 m in a steep climb, about 6 m on the flat, 9 m and more in a sprint",
      },
      skids: {
        text: "On a fixed gear, the legs lock the wheel at the same angles of the cranks, so the tire always wears at the same spots. This is their number; there may be more when either foot can be in front.",
        more: "the wear is spread around the tire, which lasts longer: a sprocket with a prime number of teeth often helps",
        less: "a few spots wear quickly: up to 3, skids eat the tire",
      },
      tensions: {
        text: "Force in the upper and lower runs of the chain, in newtons: 10 N is the weight of about 1 kg. Pedalling pulls the upper run; holding back a fixed gear pulls the lower one. The other run should be almost free; on a road bike, the spring of the rear derailleur keeps the lower one tight.",
      },
    },
    finder: {
      cs: {
        text: "Distance from the bottom bracket to the rear axle, at the front and at the rear of the track ends. It is the room to tighten the chain: the longer the slot, the more gears fit. Changing it also changes the bike which is shown.",
      },
      ratio: {
        text: "Teeth of the chainring divided by teeth of the sprocket: the lightest and the biggest gears you want. The results try to cover this range.",
        usual:
          "2.3 to 2.6 for hills, 2.6 to 3 in town, 3.3 and more on the track",
      },
      cog: {
        text: "Sprockets which you have or could buy. Small ones wear faster.",
        usual: "13 to 21 teeth",
      },
      chainring: {
        text: "Chainrings which fit your cranks and clear the chainstay of your frame.",
        usual: "46 to 55 teeth",
      },
      chainLinks: {
        text: "Number of links the chain may have. A new chain is cut to length; for one that you already have, give its number of links twice.",
      },
      wear: {
        text: "As it wears, the chain gets longer and the wheel has to move back. Each gear has to fit in the track ends up to this wear.",
        more: "the chain is kept longer, but fewer gears fit",
        less: "more gears fit, but the chain has to be replaced sooner",
        usual: "0.5 to 0.75%",
      },
      count: {
        text: "How many chainrings may share the same chain. More of them give more gears, but there is more to buy and to swap.",
      },
      halfLink: {
        text: "A half link allows an odd number of links, so more gears find their place in short track ends. The part is less common, and often weaker than an ordinary link.",
      },
      results: {
        text: "Each set works with a single chain. For each gear: its ratio, the distance per turn of the cranks, the speed at 90 rpm and the number of skid spots, which should be high to spare the tire. The bar shows where the axle is in the track ends, and how far it moves back as the chain wears.",
      },
      order: {
        text: "“Best overall” weighs how much of the wanted range is covered, the number of gears, how regular their steps are, and whether the sprockets work with several chainrings. “Kindest to tires” puts first the sets with the most skid spots.",
      },
    },
  },
};
