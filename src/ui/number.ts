/** The first number of a text such as "406,25 mm", null when there is none */
export function parseNumber(text: string): number | null {
  const found = text.replace(/\s/g, "").match(/[-−]?(\d+([.,]\d*)?|[.,]\d+)/);
  return found && Number(found[0].replace("−", "-").replace(",", "."));
}
