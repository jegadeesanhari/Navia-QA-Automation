import assert from "node:assert/strict";
import { TradingCalculator } from "./TradingCalculator";

export class MarketValidator {
  static validatePrice(price: string): void {
    assert.match(
      price,
      /^\$(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}$/,
      `Invalid price format: ${price}`,
    );

    const amount = TradingCalculator.parsePrice(price);

    assert.ok(amount.gt(0), `Market price must be positive: ${price}`);
  }

  static validatePercentage(change: string): void {
    const normalized = change.trim().replace(/−/g, "-");

    assert.match(
      normalized,
      /^[+-]?\d+\.\d{2}%$/,
      `Invalid percentage format: ${change}`,
    );
  }
}
