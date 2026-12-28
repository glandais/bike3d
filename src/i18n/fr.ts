import type { Texts } from "./i18n.ts";

/* \u00a0: the space which French puts before a colon or a % */

export const fr: Texts = {
  settings: "Réglages",
  bike: "Vélo",
  track: "Piste",
  road: "Route",
  share: "Partager",
  shareTitle: "Copier un lien vers ce vélo",
  toggleSettings: "Afficher ou masquer les réglages",
  bikeModel: "Modèle de vélo",
  drivetrain: "Transmission",
  geometry: "Géométrie",
  display: "Affichage",
  tighten: "Tendre",
  reset: "Tout réinitialiser",
  resetDone: "Retour au vélo par défaut",
  undo: "Annuler",
  redo: "Rétablir",
  loading: "Préparation du vélo…",
  noWebgl: "Impossible d’afficher le vélo\xa0: ce navigateur n’a pas WebGL 2.",
  language: "Langue",
  close: "Fermer",
  linkCopied: "Lien copié",
  copyAddress: "Copiez l’adresse de cette page pour la partager",

  views: {
    title: "Vues",
    bike: "3/4",
    side: "Côté",
    front: "Avant",
    rear: "Arrière",
    top: "Dessus",
    drivetrain: "Transmission",
    sprocket: "Pignon",
    derailleur: "Dérailleur",
    chain: "Chaîne",
    chainTitle: "Suivre un maillon de la chaîne",
  },

  groups: {
    frame: "Cadre",
    rear: "Arrière",
    fork: "Fourche",
    parts: "Pneus et manivelles",
    values: "Valeurs obtenues",
  },

  playback: { title: "Animation", play: "Lecture (P)", pause: "Pause (P)" },

  help: {
    title: "Aide et raccourcis",
    rows: [
      ["Glisser", "Tourner autour du vélo"],
      ["Molette ou pincement", "Zoomer"],
      ["Clic droit ou deux doigts", "Déplacer la vue"],
      ["Double-clic", "Tourner autour de ce point"],
      ["1 à 8", "Vues, dans leur ordre"],
      ["P ou Espace", "Pause et lecture"],
      ["↑ ↓", "Braquet plus dur, plus facile (route)"],
      ["← →", "Petit, grand plateau (route)"],
      ["Ctrl + Z", "Annuler\xa0; avec Maj, rétablir"],
      ["Clic sur une valeur", "La saisir exactement"],
      ["?", "Cette aide"],
    ],
  },

  gears: {
    title: "Vitesses",
    front: "Avant",
    rear: "Arrière",
    easier: "Facile",
    easierTitle: "Braquet plus facile (flèche vers le bas)",
    harder: "Dur",
    harderTitle: "Braquet plus dur (flèche vers le haut)",
  },

  units: {
    rpm: "tr/min",
    percent: (v) => `${v}\u00a0%`,
    teeth: (n) => `${n} dents`,
  },

  presets: {
    custom: {
      track: "Vélo de piste personnalisé",
      road: "Vélo de route personnalisé",
    },
    modified: (name) => `${name}, modifié`,
    details: (size, year, kind) => `Taille ${size} · ${year} · ${kind}`,
    restore: "Revenir à l’original",
    kinds: {
      velodrome: "vélodrome",
      aluminium: "aluminium",
      street: "ville",
      steel: "acier",
      allRound: "polyvalent",
      race: "course",
      aero: "aéro",
      endurance: "endurance",
      climbing: "montagne",
    },
  },

  controls: {
    cadence: "Cadence",
    time: "Temps",
    chainring: "Plateau",
    sprocket: "Pignon",
    groupset: "Groupe",
    chainrings: "Plateaux",
    cassette: "Cassette",
    cassetteOption: (name, cogs) => `${name} (${cogs} pignons)`,
    links: "Maillons de la chaîne",
    wear: "Usure de la chaîne",
    wheel: "Roue dans les pattes",
    slotFront: "Bases, à l’avant des pattes",
    slotRear: "Bases, à l’arrière des pattes",
    debug: "Charge de la chaîne et lignes de géométrie",
    frame: "Cadre",
    wheels: "Roues",
    paint: "Peinture",
  },

  dimensions: {
    chainStay: "Bases",
    stack: "Stack",
    reach: "Reach",
    bbDrop: "Abaissement du boîtier",
    seattubeCT: "Tube de selle (C-T)",
    seattubeAngle: "Angle du tube de selle",
    headtubeAngle: "Angle de direction",
    forkLength: "Longueur de fourche, en ligne droite",
    forkOffset: "Déport de fourche",
    lowerHeadset: "Cuvette de direction inférieure",
    tireWidth: "Largeur du pneu monté",
    crankLength: "Longueur des manivelles",
  },

  values: {
    wheelbase: "Empattement",
    frontCenter: "Boîtier – axe avant",
    trail: "Chasse",
    headTube: "Douille de direction",
    effectiveTopTube: "Tube supérieur virtuel",
    bbHeight: "Hauteur du boîtier",
  },

  warnings: {
    headTube: (length, drawn) =>
      `Douille de direction trop courte (${length} mm), dessinée avec ${drawn} mm`,
    fork: "Fourche trop courte\u00a0: le pneu avant touche la tête de fourche",
    seatTube: "Le pneu arrière toucherait un tube de selle droit",
    downTube: "Le pneu avant touche le tube diagonal",
    trail: "Chasse négative\u00a0: la direction est instable",
    pedals: "Pédales basses\u00a0: elles peuvent toucher le sol en virage",
    seatTubeHeight: "Tube de selle bien plus haut que la douille de direction",
  },

  drawing: {
    title: "Export",
    geometry: "Cotes de géométrie",
    sizes: "Cotes d’encombrement",
    download: "Dessin 2D (.dxf)",
    hint: "À l’échelle 1:1 en mm, pour les logiciels de CAO",
    make: "Télécharger le dessin",
    model: "Modèle 3D (.glb)",
    modelHint: "Le vélo tel qu’il est affiché, avec ses matières",
    makeModel: "Télécharger le modèle",
    working: "Préparation…",
    failed: "Le fichier n’a pas pu être fait",
    stack: "Stack",
    reach: "Reach",
    chainStay: "Bases",
    bbDrop: "Abaissement",
    bbHeight: "Hauteur du boîtier",
    seattubeCT: "Tube de selle C-T",
    headTube: "Douille",
    effectiveTopTube: "Tube supérieur virtuel",
    forkLength: "Fourche",
    forkOffset: "Déport",
    trail: "Chasse",
    wheelbase: "Empattement",
    frontCenter: "Boîtier – axe avant",
    crankLength: "Manivelle",
    chainLine: "Ligne de chaîne",
    length: "Longueur",
    height: "Hauteur",
    width: "Largeur",
    wheel: "Roue",
    saddle: "Hauteur de selle",
    tire: "Pneu",
    bar: "Poste de pilotage",
    pedals: "Pédales",
    notes: [
      "Cotes en mm, modèle à l’échelle 1:1",
      "Projection en premier dièdre (européenne)",
      "Textes prévus pour une impression à 1:5",
    ],
  },

  fit: {
    good: "Chaîne bien tendue",
    short: "Chaîne trop courte",
    loose: "Chaîne détendue",
    withLinks: (links, chainstay) =>
      `, tendue avec ${links} maillons à ${chainstay} mm`,
    at: (chainstay) => `, tendue à ${chainstay} mm`,
    outside: (chainstay) =>
      `\u00a0: il faut ${chainstay} mm, en dehors des pattes`,
  },

  hud: {
    chainShort: "Chaîne trop courte pour ces bases",
    gear: "Braquet",
    ratio: "Rapport",
    development: "Développement",
    tensions: "Chaîne, haut / bas",
    chainLoose: "Chaîne trop détendue, elle pourrait sauter",
    skids: "Points de skid",
    skidPatches: (single, both) =>
      single === both ? String(both) : `${single}, deux pieds ${both}`,
    rubbing: "La chaîne frotte sur le grand plateau",
    gearLoose: "Chaîne trop longue pour ce braquet",
    gearShort: "Chaîne trop courte pour ce braquet",
  },

  debug: {
    links: (links) => `Maillons\u00a0: ${links}`,
    chain: (status, slack) => {
      const words = { ok: "ok", loose: "détendue", short: "trop courte" };
      return `Chaîne\u00a0: ${words[status]}, jeu ${slack} mm`;
    },
    upperRun: (force) => `Brin supérieur\u00a0: ${force} N`,
    lowerRun: (force) => `Brin inférieur\u00a0: ${force} N`,
    crank: (rpm, torque) => `Pédalier\u00a0: ${rpm} tr/min, ${torque} N m`,
    simulated: (time) => `Temps simulé\u00a0: ${time} s`,
    lastDraw: (duration) => `Dernier rendu\u00a0: ${duration} ms`,
    fps: (fps) => `Images par seconde\u00a0: ${fps}`,
  },

  finder: {
    title: "Recherche de plateaux",
    intro:
      "Plusieurs braquets avec une seule chaîne\u00a0: changez de plateau ou " +
      "de pignon, faites glisser la roue dans ses pattes, et roulez.",
    criteria: "Votre vélo et vos souhaits",
    ranges: {
      cs: "Bases, aux deux bouts des pattes (mm)",
      ratio: "Rapports souhaités",
      cog: "Dents du pignon",
      chainring: "Dents du plateau",
      chainLinks: "Longueur de chaîne (maillons)",
    },
    min: "min",
    max: "max",
    to: "à",
    wear: "Chaîne changée à une usure de (%)",
    count: "Plateaux, au plus",
    halfLink: "Accepter un demi-maillon",
    find: "Chercher",
    reversed: (names) => `Le minimum est au-dessus du maximum\u00a0: ${names}`,
    nothing: "Rien ne convient. Essayez des plages plus larges.",
    sortBy: "Trier par",
    orders: {
      best: "Meilleur ensemble",
      gears: "Plus de braquets",
      parts: "Moins de pièces à acheter",
      skids: "Pneus ménagés",
    },
    sets: (n) => `${n} ${n > 1 ? "ensembles" : "ensemble"} de pièces`,
    more: "Afficher plus",
    oneGear: (ratio) => `1 braquet\u00a0: ${ratio}`,
    gears: (n, from, to) => `${n} braquets, de ${from} à ${to}`,
    parts: (rings, sprockets, links) =>
      `Plateau${rings.length > 1 ? "x" : ""} ${rings.join(" + ")} · ` +
      `pignon${sprockets.length > 1 ? "s" : ""} ${sprockets.join(", ")} · ` +
      `chaîne de ${links} maillons${links % 2 ? " (avec un demi-maillon)" : ""}`,
    others: "Conviennent aussi, hors des rapports souhaités\u00a0:",
    apply: "Monter sur le vélo",
    gear: (ratio, development, speed, rpm) =>
      `${ratio} · ${development} m par tour · ${speed} km/h à ${rpm} tr/min`,
    sameFoot: (patches) => `${patches} avec le même pied devant`,
    axle: (fresh, worn) =>
      `Axe à ${fresh} mm de l’avant, ${worn} avec une chaîne usée`,
  },

  ratios: {
    veryLight: "Très souple",
    light: "Souple, côtes",
    allRound: "Polyvalent",
    fast: "Rapide, routes plates",
    big: "Gros, piste",
    huge: "Énorme",
  },

  skids: {
    spots: (n) => (n === 1 ? "1 point de skid" : `${n} points de skid`),
    bad: (spots) => `${spots}\u00a0: use les pneus`,
    good: (spots) => `${spots}\u00a0: ménage les pneus`,
  },

  remarks: {
    single: "Un seul braquet",
    covers: "Couvre tous les braquets demandés",
    noLighter: (ratio) => `Rien de plus souple que ${ratio}`,
    noBigger: (ratio) => `Rien de plus gros que ${ratio}`,
    jump: (from, to) => `Grand écart entre ${from} et ${to}`,
    regular: "Écarts réguliers entre les braquets",
    twins: "Deux braquets sont identiques",
    severalTwins: "Plusieurs braquets sont identiques",
    reusable:
      "Peu de pignons à acheter\u00a0: ils servent avec plusieurs plateaux",
    kind: "Tous les braquets ménagent les pneus en skid",
    harsh: (gears) => `Le skid use les pneus avec ${gears}`,
  },
};
