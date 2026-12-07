const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const usdWhole = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
})

export const formatMoney = (n: number) => usd.format(n)
export const formatMoneyWhole = (n: number) => usdWhole.format(n)

/**
 * Turns what someone typed into a number. Accepts "$1,234.50", "1234.5",
 * "(250)" or "-250" for negatives. Returns undefined for blank, null for junk.
 */
export function parseMoney(input: string): number | undefined | null {
  const trimmed = input.trim()
  if (trimmed === '') return undefined
  const negative = /^\(.*\)$/.test(trimmed) || trimmed.startsWith('-')
  const cleaned = trimmed.replace(/[$,()\s-]/g, '')
  if (cleaned === '' || !/^\d*\.?\d*$/.test(cleaned)) return null
  const value = Math.round(Number(cleaned) * 100) / 100
  if (Number.isNaN(value)) return null
  return negative ? -value : value
}
