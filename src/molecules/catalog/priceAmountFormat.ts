/** Strip thousands commas from coin price amount text only (1,510 → 1510). */
export function stripThousandsCommasFromPriceAmount(text: string): string {
  return text.replace(/(\d{1,3}(?:,\d{3})+)(?!\d)/g, (match) => match.replaceAll(',', ''))
}