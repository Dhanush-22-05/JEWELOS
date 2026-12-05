const RUPEES_PER_SPEND_POINT = 100
const UNITS_PER_ITEM_POINT = 1
const PURCHASES_PER_FREQUENCY_BONUS = 5
const FREQUENCY_BONUS_POINTS = 25

export function calculatePurchaseLoyaltyPoints(
  purchaseAmount: number,
  itemQuantity: number,
  purchaseCount: number,
): number {
  const spendPoints = Math.floor(Math.max(0, purchaseAmount) / RUPEES_PER_SPEND_POINT)
  const itemPoints = Math.floor(Math.max(0, itemQuantity) / UNITS_PER_ITEM_POINT)
  const frequencyBonus = purchaseCount > 0 && purchaseCount % PURCHASES_PER_FREQUENCY_BONUS === 0
    ? FREQUENCY_BONUS_POINTS
    : 0

  return spendPoints + itemPoints + frequencyBonus
}