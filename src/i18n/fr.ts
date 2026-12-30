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
  geometry: "Géométrie",
  display: "Affichage",
  simulation: "Simulation",
  chainTension: "Tension de la chaîne",
  tighten: "Tendre",
  reset: "Tout réinitialiser",
  resetDone: "Retour au vélo par défaut",
  undo: "Annuler",
  redo: "Rétablir",
  progress: {
    firstBike: "Construction du vélo…",
    bike: "Construction du nouveau vélo…",
    size: "Mise aux cotes du vélo…",
    drawing: "Création du dessin…",
    model: "Création du modèle 3D…",
    surfaces: "Surfaces du cadre",
    shaders: "Lumière et matières",
    view: (view) => `Lignes visibles, vue\xa0: ${view}`,
    collect: "Formes des pièces",
    write: "Écriture du fichier",
    parts: {
      frame: "Cadre et ses décors",
      seatpost: "Tige de selle",
      rearPads: "Patins de frein",
      rearAxle: "Axe arrière",
      cockpit: "Cintre et potence",
      cables: "Câbles et durites",
      saddle: "Selle",
      frontWheel: "Roue avant",
      rearWheel: "Roue arrière",
      crankset: "Pédalier",
      sprocket: "Pignons",
      pedals: "Pédales",
      rearDerailleur: "Dérailleur arrière",
      frontDerailleur: "Dérailleur avant",
    },
  },
  noWebgl: "Impossible d’afficher le vélo\xa0: ce navigateur n’a pas WebGL 2.",
  language: "Langue",
  close: "Fermer",
  linkCopied: "Lien copié",
  copyAddress: "Copiez l’adresse de cette page pour la partager",
  wrongLink: "Ce lien ne décrit aucun vélo",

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
      ["C", "Photos et vidéos\xa0; Échap pour quitter"],
      ["Ctrl + Z", "Annuler\xa0; avec Maj, rétablir"],
      ["Clic sur une valeur", "La saisir exactement"],
      ["?", "Cette aide"],
    ],
  },

  shooting: {
    title: "Photos et vidéos",
    open: "Photos et vidéos (C)",
    leave: "Quitter (Échap)",
    photo: "Photo",
    film: "Vidéo",
    format: "Format",
    size: "Taille",
    camera: "Caméra",
    cameras: { turn: "Tour complet", free: "À la main" },
    duration: "Durée",
    seconds: (s) => `${s}\xa0s`,
    take: "Prendre la photo",
    record: "Filmer",
    stop: "Arrêter",
    stopAfter: (s) => `Arrêter · ${s}\xa0s`,
    exposing: "Prise de la photo…",
    failed: "L’image n’a pas pu être créée\xa0: essayez une taille plus petite",
  },

  explain: {
    title: (field) => `Aide\xa0: ${field}`,
    more: "En augmentant",
    less: "En diminuant",
    usual: "Valeurs courantes",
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

  parts: {
    title: "Pièces",
    list: "Toutes les pièces",
    settings: "Réglages",
    own: "d’origine",
    misfits: (n) =>
      n === 1 ? "1 pièce incompatible" : `${n} pièces incompatibles`,
    slots: {
      frame: "Cadre et fourche",
      stem: "Potence",
      bar: "Cintre",
      seatpost: "Tige de selle",
      saddle: "Selle",
      wheels: "Roues et pneus",
      gear: "Braquet et chaîne",
      groupset: "Groupe",
      crankset: "Pédalier",
      cassette: "Cassette",
      derailleur: "Dérailleur arrière",
      pedals: "Pédales",
    },
    custom: { track: "Bike3d Piste", road: "Bike3d Route" },
    names: {
      flat: "Cintre droit",
      integrated: "Monobloc en carbone",
      power: "Specialized Power",
      aerofly: "S-Works Aerofly II",
      onePiece: "D’une seule pièce avec le cintre",
    },
    wheels: {
      classic: "Classiques, 32 rayons",
      carbon: "Carbone, jantes hautes",
      disc: "Carbone, pour freins à disque",
      rim: "Carbone, pour freins sur jante",
    },
    cranksets: {
      classic: "Classique, à cinq branches",
      solid: "Disque plein, manivelles usinées",
    },
    pedals: {
      toeclips: "Cale-pieds et courroies",
      clipless: "Automatiques route (SPD-SL)",
      spd: "Automatiques gravel et VTT (SPD)",
    },
    frameDetail: "Géométrie à dessiner soi-même",
    stems: {
      own: "Faite pour son propre cadre",
      quill: "À plongeur, entre dans le pivot",
      threadless: "Serrée sur le pivot",
    },
    drops: (width, reach) => `Route · ${width} mm · reach ${reach} mm`,
    trackDrops: (width, reach) => `Piste · ${width} mm · reach ${reach} mm`,
    flat: (width) => `Droit · ${width} mm`,
    onePiece: (width) => `Potence et cintre · ${width} mm`,
    posts: { round: "27,2 mm", own: "À la forme de son cadre" },
    setback: (mm) => (mm ? `recul ${mm} mm` : "sans recul"),
    saddleHeight: (mm) => `Réglée à ${mm} mm`,
    tires: (mm) => `Pneus de ${mm} mm`,
    cranks: (mm) => `Manivelles de ${mm} mm`,
    gear: (ring, cog) => `${ring} × ${cog}`,
    chain: (links) => `Chaîne de ${links} maillons`,
    cogs: (n) => `${n} pignons`,
    biggestCog: (teeth) => `Jusqu’à un pignon de ${teeth} dents`,
    electronic: "Passage électrique",
    wireless: "Passage sans fil",
    cable: "Passage par câble",
    reasons: {
      quillFrame: "Cette fourche demande une potence à plongeur",
      ownStem: "Ce cadre n’accepte que sa propre potence",
      otherStem: "Faite pour le pivot d’un autre cadre",
      thinClamp: "Le collier de la potence a un autre diamètre",
      ownBar: "La potence de ce cadre ne tient que son type de cintre",
      outsideCables: "Les câbles de ce cadre ne peuvent pas passer dedans",
      noLevers: "Sans leviers de frein, qu’il faut sur ce vélo",
      noShifters: "Sans commandes de vitesses",
      ownPost: "Le tube de selle de ce cadre a sa propre forme",
      otherPost: "Faite pour le tube de selle d’un autre cadre",
      noBrakeTrack: "Pas de surface de freinage pour les freins sur jante",
      bigCog: "Son plus grand pignon dépasse ce qu’accepte le dérailleur",
      smallCage: "N’accepte pas le plus grand pignon de la cassette",
    },
    notes: {
      frame:
        "Sa géométrie et sa peinture viennent avec lui. Les autres pièces restent quand elles sont compatibles.",
      wheels: "Elles suivent les freins du cadre.",
      stem: "Le cintre et la potence ne font qu’une pièce. Prenez un autre cintre pour choisir une potence.",
      saddle: "Toutes les selles vont\xa0: elles ont les mêmes rails.",
      groupset:
        "Leviers, freins, dérailleur avant et chaîne. Il change aussi le pédalier, la cassette et le dérailleur arrière.",
      family: "Seules les pièces faites pour ce groupe vont ensemble.",
    },
    replaced: (names) => `Incompatible, remplacé\xa0: ${names.join(", ")}`,
    editGeometry: "Modifier sa géométrie",
  },

  controls: {
    effort: "Effort",
    efforts: { cadence: "Cadence", power: "Puissance et pente" },
    autoShift: "Passage automatique des vitesses",
    cadence: "Cadence",
    power: "Puissance",
    grade: "Pente",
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

  saddle: { height: "Hauteur de selle" },

  rider: {
    title: "Cycliste",
    shown: "Cycliste sur le vélo",
    failed: "Le cycliste n’a pas pu être chargé",
    position: "Position",
    ownPosition: "Personnalisée",
    positions: {
      touring: "Cyclotouriste, redressée",
      courier: "Coursier, très redressée",
      endurance: "Endurance",
      sport: "Sportive",
      drops: "Mains en bas du cintre",
      aero: "Aéro, avant-bras à l’horizontale",
      paws: "Aéro, avant-bras sur le cintre",
    },
    hands: "Mains",
    places: {
      tops: "En haut du cintre",
      hoods: "Sur les cocottes",
      level: "Sur les cocottes, avant-bras à l’horizontale",
      drops: "En bas du cintre",
      paws: "Avant-bras posés en haut du cintre",
    },
    flatHands: {
      tops: "Près de la potence",
      hoods: "Sur les poignées",
      level: "Sur les poignées, avant-bras à l’horizontale",
      drops: "Sur les poignées, comme en bas d’un cintre route",
      paws: "Avant-bras posés sur le cintre",
    },
    lean: "Angle du buste souhaité",
    fitted: "Taille adaptée à la selle",
    height: "Taille du cycliste",
    results: "Posture obtenue",
    angles: {
      height: "Taille",
      trunk: "Buste, par rapport au sol",
      elbow: "Flexion des coudes",
      knee: "Flexion des genoux",
    },
  },

  cockpit: {
    spacers: "Entretoises sous la potence",
    stemLength: "Longueur de potence",
    stemAngle: "Angle de potence",
    barWidth: "Largeur du cintre",
    barReach: "Reach du cintre",
    barFlare: "Flare du cintre",
    notes: {
      quill:
        "Potence à plongeur, qui entre dans le pivot\xa0: ni entretoises, ni cockpit monobloc.",
      own: "Cette potence ne va que sur ce cadre\xa0: elle existe en 6 et 12°, de 80 à 140 mm, pour un cintre route.",
      outside:
        "Les câbles de frein restent à l’extérieur du cadre\xa0: pas de cockpit monobloc.",
      integrated:
        "La potence et le cintre ne font qu’une pièce\xa0: l’angle ne se change pas, et les éventuelles durites sont cachées à l’intérieur.",
    },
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
    hardGear: "Braquet trop dur pour cette puissance",
    stalled: "Braquet trop dur pour cette pente\xa0: le vélo s’est arrêté",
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
    results: "Résultats",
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

  /** What the fields are, and for the geometry how the bike then behaves */
  about: {
    preset: {
      text: "Un vélo réel, d’après la fiche publiée. Il remplace la géométrie, la transmission et l’apparence du vélo. Dès qu’une cote change, le vélo est indiqué comme modifié.",
    },
    fit: {
      text: "Compare la longueur de la chaîne à la distance entre le boîtier et l’axe arrière. Trop détendue, elle peut sauter, ce qui est dangereux en pignon fixe\xa0; trop tendue, elle use les roulements. «\xa0Tendre\xa0» déplace la roue dans les pattes, et change le nombre de maillons quand cela ne suffit pas.",
    },
    controls: {
      effort: {
        text: "Soit les jambes tiennent une cadence sur le plat, quoi qu’il en coûte, soit elles donnent une puissance dans une pente\xa0: la vitesse et la cadence dépendent alors du braquet, du poids, de l’air et des pneus. Un vélo a de l’inertie\xa0: un changement met jusqu’à une minute à se stabiliser.",
      },
      autoShift: {
        text: "Change de vitesse pour rester entre 70 et 100 tr/min. Choisir une vitesse le désactive.",
      },
      power: {
        text: "Ce que les jambes donnent au plus. Elles ne poussent plus au-delà de 115 tr/min\xa0: en descente, un vélo de route passe alors en roue libre, tandis qu’en pignon fixe elles retiennent le vélo. À très basse cadence, c’est leur force qui limite.",
        usual: "100 à 250 W pendant des heures, 1000 W quelques secondes",
      },
      grade: {
        text: "Dénivelé pour 100 m de route, négatif en descente. Le cycliste et son vélo pèsent environ 80 kg. Le vélo reste dessiné sur un sol plat.",
        usual: "5 à 8\xa0% dans un long col, plus de 10\xa0% dans un mur",
      },
      cadence: {
        text: "Nombre de tours de manivelles par minute. En dessous de zéro, on pédale à l’envers\xa0: un pignon fixe recule alors, tandis qu’un vélo de route reste en roue libre.",
        usual:
          "80 à 100 tr/min sur route, bien plus de 120 en sprint sur piste",
      },
      time: {
        text: "Vitesse de l’animation. Au ralenti, on voit comment la chaîne se pose sur les dents ou comment une vitesse passe. La cadence et la vitesse du vélo restent les mêmes.",
      },
      chainring: {
        text: "Nombre de dents au pédalier. Avec le pignon, il définit le braquet. Il faut ensuite retendre la chaîne.",
        more: "braquet plus dur\xa0: plus de distance par tour de manivelle, mais plus d’effort pour démarrer et grimper",
        less: "braquet plus facile\xa0: démarrages et montées plus aisés, mais les jambes tournent plus vite à la même vitesse",
      },
      sprocket: {
        text: "Nombre de dents à la roue arrière. Une dent ici change le braquet à peu près autant que trois au plateau.",
        more: "braquet plus facile, et moins d’usure, car l’effort se répartit sur plus de dents",
        less: "braquet plus dur, et usure plus rapide des dents et de la chaîne",
      },
      groupset: {
        text: "Famille de pièces conçues pour fonctionner ensemble\xa0: pédalier, dérailleurs, cassette et chaîne. Il fixe le nombre de vitesses, ainsi que les plateaux et les cassettes proposés.",
      },
      chainrings: {
        text: "Nombre de dents des plateaux, le plus grand d’abord. Les grands conviennent aux allures rapides sur le plat, les petits aux longues montées. Avec un seul plateau, pas de dérailleur avant, mais les écarts entre vitesses sont plus grands ou la plage est plus réduite.",
      },
      cassette: {
        text: "Dents du plus petit et du plus grand pignon. Un grand dernier pignon facilite les montées. Une plage étendue agrandit aussi les écarts entre les vitesses\xa0: il est plus difficile de garder la même cadence.",
      },
      links: {
        text: "Longueur de la chaîne. Un maillon mesure un demi-pouce, soit 12,7 mm. Deux maillons de plus reculent la roue d’environ 12,7 mm. Un nombre impair demande un demi-maillon.",
      },
      wear: {
        text: "Allongement de la chaîne à mesure que ses axes s’usent\xa0: à 1\xa0%, 100 mm en mesurent 101. Une chaîne usée se détend, il faut donc reculer la roue, et elle use les dents.",
        usual: "une chaîne se remplace entre 0,5 et 0,75\xa0%",
      },
      wheel: {
        text: "Distance du boîtier à l’axe arrière, qui coulisse dans les pattes. Sans dérailleur, c’est elle qui tend la chaîne\xa0: quelques dixièmes de millimètre suffisent.",
        more: "chaîne plus tendue\xa0; l’empattement s’allonge, le vélo est un peu plus stable",
        less: "chaîne plus détendue\xa0; la roue arrière se rapproche, le vélo est un peu plus vif",
      },
      slotFront: {
        text: "Bases les plus courtes que le cadre permet, avec l’axe à l’avant des pattes.",
        more: "la roue ne peut plus autant s’approcher\xa0: vélo plus calme, plus de place pour le pneu",
        less: "un arrière plus court et plus vif devient possible, mais le pneu se rapproche du tube de selle",
      },
      slotRear: {
        text: "Bases les plus longues que le cadre permet, avec l’axe à l’arrière des pattes. La distance entre les deux bouts est la marge pour tendre la chaîne.",
        more: "plus de braquets possibles avec la même chaîne, et son usure se rattrape plus longtemps",
        less: "moins de braquets possibles sans changer la longueur de la chaîne",
      },
      debug: {
        text: "Colore chaque maillon selon l’effort qu’il transmet, en repère un, et trace les lignes de la géométrie. Des valeurs de la simulation s’ajoutent sous la vitesse.",
      },
    },
    dimensions: {
      chainStay: {
        text: "Distance du boîtier de pédalier à l’axe arrière.",
        more: "empattement plus long\xa0: plus stable et plus confortable, chaîne moins croisée, place pour de gros pneus, mais moins réactif",
        less: "la roue arrière passe sous le cycliste\xa0: vélo plus vif et meilleure motricité en montée, mais plus nerveux",
        usual:
          "405 à 415 mm sur un vélo de course, 420 mm et plus en endurance",
      },
      stack: {
        text: "Hauteur du sommet de la douille de direction au-dessus du boîtier. Avec le reach, il donne la vraie taille d’un cadre.",
        more: "guidon plus haut\xa0: position redressée, moins de tension dans le dos et la nuque, mais plus de traînée et moins de poids sur la roue avant",
        less: "guidon plus bas\xa0: position aérodynamique, avec plus de poids sur la roue avant, qui demande de la souplesse",
        usual:
          "stack ÷ reach\xa0: environ 1,4 en course, 1,5 et plus en endurance, 1,25 à 1,4 sur piste",
      },
      reach: {
        text: "Distance horizontale du boîtier au sommet de la douille de direction. C’est la longueur du vélo quand on pédale en danseuse.",
        more: "position allongée\xa0; la roue avant s’éloigne\xa0: plus stable à haute vitesse, moins de risque de la toucher du pied, mais moins maniable",
        less: "position ramassée\xa0; empattement plus court\xa0: plus maniable, mais le pied peut toucher la roue avant",
        usual: "380 à 410 mm en taille moyenne",
      },
      bbDrop: {
        text: "Hauteur des axes de roue au-dessus du boîtier de pédalier.",
        more: "centre de gravité plus bas\xa0: vélo posé et stable en virage, mais les pédales se rapprochent du sol",
        less: "boîtier plus haut\xa0: plus de garde au sol pour pédaler en virage, ce qui compte en pignon fixe ou sur une piste inclinée, mais on se sent perché",
        usual: "environ 70 mm sur route, 50 à 60 mm sur piste",
      },
      seattubeCT: {
        text: "Longueur du tube de selle, du centre du boîtier à son sommet (C-T). Elle ne change presque pas le comportement\xa0: le stack et le reach en disent plus sur la taille.",
        more: "la tige de selle sort moins\xa0: assise plus rigide, et moins de marge pour baisser la selle",
        less: "la tige de selle sort plus\xa0: elle fléchit davantage et filtre les chocs, et le cadre est plus léger et plus facile à enjamber",
      },
      seattubeAngle: {
        text: "Angle du tube de selle avec le sol. Il place la selle en arrière du boîtier.",
        more: "la selle avance\xa0: hanches ouvertes et plus de poids sur l’avant, bon pour les positions aérodynamiques et les sprints, mais les bras portent plus",
        less: "la selle recule\xa0: plus de poids sur la roue arrière et bras soulagés, confortable sur de longues sorties, mais les hanches sont plus fermées",
        usual: "73 à 74,5° sur route, jusqu’à 76° sur piste",
      },
      headtubeAngle: {
        text: "Angle de l’axe de direction avec le sol. C’est l’un des réglages qui changent le plus le comportement\xa0: un degré modifie la chasse d’environ 6 mm.",
        more: "direction plus droite\xa0: moins de chasse et empattement plus court, donc une direction vive et précise, nerveuse à haute vitesse",
        less: "direction plus couchée\xa0: plus de chasse et empattement plus long, donc un vélo stable en descente, plus lent à tourner et plus lourd à diriger à basse vitesse",
        usual: "71 à 74° sur route, 73 à 75° sur piste",
      },
      forkLength: {
        text: "Distance de l’axe avant à l’appui du jeu de direction sur la fourche, en ligne droite. Ici, le stack et les angles sont conservés\xa0: seule la douille de direction change. Sur un vrai cadre, une fourche plus longue relèverait l’avant\xa0: angles plus couchés et plus de chasse.",
        more: "plus de place pour le pneu, et douille de direction plus courte",
        less: "fourche plus courte et plus rigide, douille plus longue, mais le pneu se rapproche de la tête de fourche",
        usual:
          "365 à 375 mm avec freins sur jante, jusqu’à 395 mm avec disques et gros pneus",
      },
      forkOffset: {
        text: "Distance de l’axe avant à l’axe de direction, aussi appelée cintrage. Un millimètre de plus enlève environ 1 mm de chasse.",
        more: "moins de chasse\xa0: direction plus légère et plus vive\xa0; la roue avance et s’éloigne des pieds",
        less: "plus de chasse\xa0: la direction tient mieux sa ligne, mais demande plus d’effort\xa0; la roue se rapproche des pieds",
        usual: "43 à 53 mm sur route, 30 à 45 mm sur piste",
      },
      lowerHeadset: {
        text: "Hauteur de la cuvette inférieure du jeu de direction, entre la fourche et la douille. Ici, le stack et les angles sont conservés\xa0: le comportement ne change pas.",
        more: "cuvette externe\xa0: la douille de direction est plus courte",
        less: "jeu de direction intégré au cadre\xa0: la douille descend jusqu’à la fourche",
        usual: "0 à 2 mm en intégré, 8 à 13 mm en externe",
      },
      tireWidth: {
        text: "Largeur réelle du pneu sur sa jante, souvent différente de celle inscrite dessus. La roue grandit aussi\xa0: le boîtier monte, et le développement et la chasse augmentent légèrement.",
        more: "pression plus basse\xa0: plus de confort et d’adhérence, plus rapide sur route abîmée, mais plus lourd et avec plus de traînée",
        less: "plus léger et plus aérodynamique sur un sol lisse, mais plus dur et moins adhérent",
        usual: "23 mm sur piste, 25 à 32 mm sur route",
      },
      crankLength: {
        text: "Distance du boîtier à l’axe de la pédale.",
        more: "plus de bras de levier à basse cadence, mais les genoux et les hanches plient plus, et la pédale se rapproche du sol et de la roue avant",
        less: "plus facile de tourner vite les jambes et de rester couché, plus de garde au sol en virage, mais il faut appuyer plus fort pour le même couple",
        usual:
          "165 à 175 mm, selon la longueur des jambes\xa0; souvent 165 mm sur piste",
      },
    },
    rider: {
      shown: {
        text: "Un cycliste assis sur la selle, qui tient le cintre et pédale. Quand une cote change, la position s’adapte. Le corps vient de MHR, le modèle de Meta, par Human Lab\xa0; cette personne n’existe pas. Il apparaît sur les photos, les vidéos et dans le modèle 3D, mais pas sur le dessin 2D.",
      },
      position: {
        text: "Positions courantes, chacune avec une place pour les mains et un angle du buste. Plus le buste est bas, moins il arrête d’air\xa0: lors d’un essai en soufflerie à 40 km/h, 318 W en haut du cintre, 272 W en bas et 235 W sur les cocottes avec les avant-bras à l’horizontale. Les valeurs changent beaucoup d’un cycliste à l’autre.",
      },
      hands: {
        text: "Un cintre route offre plusieurs prises. Le haut du cintre est la plus redressée. Sur les cocottes, les freins sont sous les doigts\xa0; avec les avant-bras à l’horizontale, les bras se cachent derrière les mains. Le bas du cintre abaisse le buste et permet de freiner plus fort. Avant-bras posés en haut du cintre, on ne tient plus vraiment le guidon\xa0: l’UCI l’interdit en course sur route depuis 2021. Sans leviers de frein, les mains tiennent les courbes du cintre à la place des cocottes.",
      },
      lean: {
        text: "Des hanches aux épaules, par rapport au sol\xa0: 90° correspond à un buste droit. Le cintre et la longueur des bras le limitent\xa0: l’angle obtenu est indiqué plus bas.",
        more: "buste redressé et bras plus tendus\xa0: on respire et on regarde autour de soi plus facilement, mais avec plus de traînée",
        less: "buste bas et coudes pliés\xa0: moins de traînée, mais il faut des hanches souples et une nuque qui se relève",
        usual:
          "45 à 50° en haut du cintre, environ 37° sur les cocottes, 25 à 30° en bas du cintre",
      },
      fitted: {
        text: "Le cycliste a la taille pour laquelle la selle est bien réglée, soit environ 2,4 × sa hauteur. Sinon, vous choisissez la taille et voyez l’effet de la selle sur les genoux.",
      },
      height: {
        text: "Avec des proportions courantes. Elle reste proche de celle qui convient à la selle, sinon les pieds n’atteindraient pas les pédales.",
        more: "jambes plus pliées, et buste plus long pour le même vélo",
        less: "jambes plus tendues, et cintre plus éloigné",
      },
      angles: {
        height: {
          text: "Celle du cycliste dessiné.",
        },
        trunk: {
          text: "Angle obtenu, des hanches aux épaules.",
        },
        elbow: {
          text: "0° correspond à un bras tendu.",
          usual:
            "10 à 30° bras relâchés, environ 90° avant-bras à l’horizontale",
        },
        knee: {
          text: "Plus petite et plus grande flexion sur un tour de manivelles\xa0; 0° correspond à une jambe tendue. La plus petite indique si la selle est à la bonne hauteur.",
          usual: "25 à 40° quand la pédale est au plus bas",
        },
      },
    },
    saddle: {
      height: {
        text: "Distance du centre du boîtier de pédalier au sommet de la selle, le long du tube de selle. Elle se règle selon les jambes du cycliste, pas selon le vélo\xa0: pédale au plus bas, le genou reste légèrement plié. Le tube de selle limite la hauteur la plus basse.",
        more: "jambes plus tendues\xa0: moins de charge sur l’avant des genoux, mais trop haut, le bassin se balance et l’arrière des genoux souffre\xa0; la selle recule aussi, et le guidon paraît plus bas",
        less: "genoux plus pliés\xa0: plus facile de poser le pied au sol, mais les cuisses fatiguent plus vite, et trop bas, l’avant des genoux souffre",
        usual: "environ 0,88 × l’entrejambe, soit 700 à 760 mm pour 80 à 86 cm",
      },
    },
    cockpit: {
      kind: {
        text: "Un cintre route offre plusieurs positions aux mains, un cintre droit une seule, redressée, avec les freins toujours sous les doigts. En une seule pièce de carbone, la potence et le cintre sont plus légers et plus aérodynamiques, mais rien ne se règle sans changer toute la pièce. Chaque vélo ne propose que ce que son cadre accepte.",
      },
      spacers: {
        text: "Hauteur des bagues entre le jeu de direction et la potence.",
        more: "guidon plus haut et un peu plus proche\xa0: plus confortable, mais plus de traînée, et le pivot fléchit davantage",
        less: "guidon plus bas et un peu plus loin\xa0: aérodynamique, mais demande de la souplesse",
        usual: "0 à 30 mm avec un pivot en carbone",
      },
      stemLength: {
        text: "Distance du pivot au centre du cintre, le long de la potence.",
        more: "position allongée, avec plus de poids sur la roue avant\xa0; la direction paraît plus calme",
        less: "position ramassée\xa0; la direction paraît plus vive",
        usual: "90 à 120 mm sur route, 50 à 90 mm avec un cintre droit",
      },
      stemAngle: {
        text: "Angle de la potence par rapport à la perpendiculaire au pivot. Comme celui-ci penche vers l’arrière, une potence à −17° est à peu près horizontale. Beaucoup de potences se retournent\xa0: −6° devient alors +6°.",
        more: "guidon plus haut et un peu plus proche\xa0: position redressée",
        less: "guidon plus bas\xa0: position aérodynamique",
        usual: "−6 à −8° sur route, jusqu’à −17° et moins sur piste",
      },
      barWidth: {
        text: "Sur un cintre route, distance entre les leviers, ou entre les courbes sans leviers, d’axe en axe. Sur un cintre droit, distance d’un bout à l’autre.",
        more: "plus de bras de levier et de contrôle, poitrine ouverte, mais plus de traînée",
        less: "plus aérodynamique, et plus facile en peloton ou en ville, mais direction plus vive",
        usual:
          "380 à 440 mm pour un cintre route, 560 à 740 mm pour un cintre droit",
      },
      barReach: {
        text: "Distance horizontale du haut du cintre à l’avant de la courbe.",
        more: "mains plus loin sur les leviers, et plus grand changement de position depuis le haut",
        less: "leviers plus proches\xa0: cintre compact, plus facile avec de petites mains ou des bras courts",
        usual: "70 à 85 mm",
      },
      barFlare: {
        text: "Angle du bas du cintre, qui s’ouvre vers l’extérieur en descendant.",
        more: "bas du cintre plus large que les leviers\xa0: plus de contrôle sur terrain accidenté, et plus de place pour les poignets",
        less: "bas du cintre droit, classique et étroit",
        usual: "0 à 6° sur route, 12 à 25° en gravel",
      },
    },
    values: {
      wheelbase: {
        text: "Distance entre les deux axes de roue. Il dépend des bases, du reach, de l’angle de direction et du déport de fourche.",
        more: "stable en ligne droite et en descente, plus confortable, mais virages plus larges",
        less: "maniable et prompt à changer de direction, mais plus nerveux à haute vitesse",
        usual: "960 à 1010 mm",
      },
      frontCenter: {
        text: "Distance du boîtier de pédalier à l’axe avant.",
        more: "moins de poids sur la roue avant\xa0: rassurant en descente, et le pied reste à l’écart de la roue",
        less: "plus de poids sur la roue avant\xa0: elle accroche et réagit bien, mais le pied peut la toucher dans les virages serrés",
        usual: "570 à 610 mm",
      },
      trail: {
        text: "Distance au sol entre l’axe de direction et le contact du pneu avant, qui suit cet axe comme une roulette de chariot. Elle dépend de l’angle de direction, du déport de fourche et de la taille de la roue, et en dit long sur la direction.",
        more: "la direction se redresse d’elle-même\xa0: vélo stable, facile à tenir sans les mains, mais plus lent et plus lourd en virage",
        less: "direction légère et vive, qui demande plus d’attention à haute vitesse\xa0; négative, elle est instable",
        usual: "55 à 65 mm",
      },
      headTube: {
        text: "Longueur de la douille de direction. C’est ce qui reste entre le stack, la fourche et le jeu de direction.",
        more: "avant haut sans entretoises sous la potence, pour une position redressée",
        less: "avant bas pour une position aérodynamique\xa0; trop courte, elle n’est pas réalisable",
      },
      effectiveTopTube: {
        text: "Distance horizontale du sommet de la douille de direction à la ligne du tube de selle. C’est la longueur du vélo en position assise, avant le choix de la potence.",
        more: "position allongée sur la selle\xa0: aérodynamique, mais plus de charge sur le dos et les bras",
        less: "position redressée et détendue sur la selle",
        usual: "540 à 565 mm en taille moyenne",
      },
      bbHeight: {
        text: "Hauteur du boîtier au-dessus du sol\xa0: rayon de la roue moins l’abaissement du boîtier.",
        more: "plus de garde au sol pour pédaler en virage, mais centre de gravité plus haut",
        less: "vélo posé et stable en virage, mais les pédales peuvent toucher le sol",
        usual: "265 à 285 mm",
      },
    },
    drawing: {
      geometry: {
        text: "Ajoute les cotes que donnent les fiches des fabricants, comme le stack, le reach, les angles et la chasse, sur la vue de côté, et la ligne de chaîne sur la vue de dessus.",
      },
      sizes: {
        text: "Ajoute la longueur, la hauteur et la largeur totales du vélo, la hauteur de selle, et les dimensions de la roue, du pneu, du poste de pilotage et des pédales.",
      },
    },
    hud: {
      gear: {
        text: "Dents du plateau et du pignon utilisés en ce moment.",
      },
      ratio: {
        text: "Tours de la roue arrière pour un tour de manivelles\xa0: dents du plateau divisées par dents du pignon.",
        more: "braquet plus dur, plus rapide à la même cadence",
        less: "braquet plus facile, pour démarrer et grimper",
        usual: "2,6 à 3 pour un pignon fixe en ville, 3,3 et plus sur piste",
      },
      development: {
        text: "Distance parcourue pour un tour de manivelles\xa0: le rapport multiplié par la circonférence de la roue avec son pneu. Il permet de comparer des braquets quelle que soit la taille des roues.",
        usual:
          "2 à 3 m en montée raide, environ 6 m sur le plat, 9 m et plus au sprint",
      },
      skids: {
        text: "En pignon fixe, les jambes bloquent la roue toujours aux mêmes angles de manivelles\xa0: le pneu s’use donc aux mêmes endroits. C’est leur nombre\xa0; il peut augmenter si l’on sait mettre l’un ou l’autre pied devant.",
        more: "l’usure se répartit autour du pneu, qui dure plus longtemps\xa0: un pignon au nombre de dents premier aide souvent",
        less: "quelques points s’usent vite\xa0: jusqu’à 3, les skids dévorent le pneu",
      },
      tensions: {
        text: "Force dans les brins supérieur et inférieur de la chaîne, en newtons\xa0: 10 N correspondent au poids d’environ 1 kg. Pédaler tire sur le brin supérieur\xa0; retenir un pignon fixe tire sur le brin inférieur. L’autre brin doit rester presque libre\xa0; sur un vélo de route, le ressort du dérailleur arrière garde le brin inférieur tendu.",
      },
    },
    finder: {
      cs: {
        text: "Distance du boîtier à l’axe arrière, à l’avant et à l’arrière des pattes. C’est la marge pour tendre la chaîne\xa0: plus elle est longue, plus il y a de braquets possibles. La modifier change aussi le vélo affiché.",
      },
      ratio: {
        text: "Dents du plateau divisées par dents du pignon\xa0: le braquet le plus souple et le plus gros que vous voulez. Les résultats cherchent à couvrir cette plage.",
        usual: "2,3 à 2,6 en côte, 2,6 à 3 en ville, 3,3 et plus sur piste",
      },
      cog: {
        text: "Pignons que vous avez ou pourriez acheter. Les petits s’usent plus vite.",
        usual: "13 à 21 dents",
      },
      chainring: {
        text: "Plateaux qui se montent sur votre pédalier et passent à côté des bases du cadre.",
        usual: "46 à 55 dents",
      },
      chainLinks: {
        text: "Nombre de maillons que la chaîne peut avoir. Une chaîne neuve se coupe à la bonne longueur\xa0; pour une chaîne que vous avez déjà, indiquez deux fois son nombre de maillons.",
      },
      wear: {
        text: "En s’usant, la chaîne s’allonge et la roue doit reculer. Chaque braquet doit tenir dans les pattes jusqu’à cette usure.",
        more: "la chaîne est gardée plus longtemps, mais moins de braquets conviennent",
        less: "plus de braquets conviennent, mais la chaîne se remplace plus tôt",
        usual: "0,5 à 0,75\xa0%",
      },
      count: {
        text: "Combien de plateaux peuvent partager la même chaîne. En avoir plus donne plus de braquets, mais il y a plus à acheter et à changer.",
      },
      halfLink: {
        text: "Un demi-maillon permet un nombre impair de maillons\xa0: plus de braquets trouvent leur place dans des pattes courtes. La pièce est moins courante, et souvent moins solide qu’un maillon ordinaire.",
      },
      results: {
        text: "Chaque ensemble fonctionne avec une seule chaîne. Pour chaque braquet\xa0: son rapport, la distance par tour de manivelles, la vitesse à 90 tr/min et le nombre de points de skid, qui doit être élevé pour ménager le pneu. La barre montre où se trouve l’axe dans les pattes, et de combien il recule quand la chaîne s’use.",
      },
      order: {
        text: "«\xa0Meilleur ensemble\xa0» tient compte de la part couverte de la plage souhaitée, du nombre de braquets, de la régularité de leurs écarts et des pignons qui servent avec plusieurs plateaux. «\xa0Pneus ménagés\xa0» place d’abord les ensembles qui ont le plus de points de skid.",
      },
    },
  },
};
