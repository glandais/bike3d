export interface FinderInputs {
  csMin: number;
  csMax: number;
  ratioMin: number;
  ratioMax: number;
  cogMin: number;
  cogMax: number;
  chainringMin: number;
  chainringMax: number;
  chainLinksMin: number;
  chainLinksMax: number;
  allowHalfLink: boolean;
  maxChainWear: number;
  chainringCount: number;
}

export interface ValidCog {
  chainring: number;
  cog: number;
  ratio: number;
  ratioValid: boolean;
  chainstay: number;
  chainstayWeared: number;
  skidPatchesSingleLegged: number;
  skidPatchesAmbidextrous: number;
}

export interface ChainringCombo {
  chainring: number;
  allCogs: ValidCog[];
}

export interface ChainringsCombo {
  chainrings: number[];
  chainLinks: number;
  allCogs: ValidCog[];
  score: number;
  ratioCount: number;
  ratioCoverage: number;
  maxGap: number;
  // Score components
  coverageScore: number;
  countScore: number;
  evennessScore: number;
  reusabilityScore: number;
}
