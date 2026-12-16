export type NumberRange = [min: number, max: number]

/** 讀取使用者輸入的數字。不是數字或超出範圍時回傳 null。中文輸入法的全形數字也可以使用。 */
export function parseNumber(text: string, [min, max]: NumberRange): number | null {
  const normalized = text.normalize('NFKC').trim()
  const value = Number(normalized)
  return normalized !== '' && value >= min && value <= max ? value : null
}
