import Decimal from "decimal.js";

export class TradingCalculator {
  // Convert formatted currency into Decimal

  static parsePrice(value: string): Decimal {
    const normalizedValue = value.replace(/[$,\s]/g, "").replace(/−/g, "-");

    return new Decimal(normalizedValue);
  }

  // Normalize monetary value

  static normalizePrice(value: string): string {
    return this.parsePrice(value).toFixed(2, Decimal.ROUND_HALF_EVEN);
  }

  // Calculate order estimated total

  static calculateOrderTotal(price: string, quantity: number): string {
    return this.parsePrice(price)
      .mul(quantity)
      .toFixed(2, Decimal.ROUND_HALF_EVEN);
  }

  // Calculate original investment amount

  static calculateCostBasis(averageCost: string, quantity: number): string {
    return this.parsePrice(averageCost)
      .mul(quantity)
      .toFixed(2, Decimal.ROUND_HALF_EVEN);
  }

  // Calculate current market value

  static calculateMarketValue(marketPrice: string, quantity: number): string {
    return this.parsePrice(marketPrice)
      .mul(quantity)
      .toFixed(2, Decimal.ROUND_HALF_EVEN);
  }

  // Calculate unrealized profit or loss

  static calculatePnl(marketValue: string, costBasis: string): string {
    return this.parsePrice(marketValue)
      .minus(this.parsePrice(costBasis))
      .toFixed(2, Decimal.ROUND_HALF_EVEN);
  }

  // Calculate percentage return

  static calculatePnlPercentage(pnl: string, costBasis: string): string {
    const cost = this.parsePrice(costBasis);

    if (cost.isZero()) {
      return "0.00";
    }

    return this.parsePrice(pnl)
      .div(cost)
      .mul(100)
      .toFixed(2, Decimal.ROUND_HALF_EVEN);
  }

  // Calculate tolerance for rounded UI values

  static calculateRoundingTolerance(quantity: number): number {
    return new Decimal(quantity).abs().mul(0.005).plus(0.01).toNumber();
  }

  static calculateBuyLimitPrice(
    referencePrice: string,
    discountPercentage: number,
  ): string {
    return this.parsePrice(referencePrice)
      .mul(new Decimal(1).minus(new Decimal(discountPercentage).div(100)))
      .toFixed(2);
  }
}
