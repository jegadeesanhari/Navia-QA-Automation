import { BaseScreen } from "../BaseScreen";
import { $ } from "@wdio/globals";

export class MarketsScreen extends BaseScreen {
  private readonly marketsRoot = "id=markets.root";

  private readonly watchlistTab = "id=markets.segment.watchlist";

  private readonly stocksTab = "id=markets.segment.stocks";

  private readonly cryptoTab = "id=markets.segment.crypto";

  private readonly marketsList = "id=markets.list";

  // Dynamic locators

  private asset(symbol: string): string {
    return `id=markets.asset.${symbol}`;
  }

  private assetPrice(symbol: string): string {
    return `id=markets.asset.${symbol}.price`;
  }

  private assetChange(symbol: string): string {
    return `id=markets.asset.${symbol}.change`;
  }

  // Screen validation

  async verifyMarketsScreen(): Promise<void> {
    await this.waitForVisible(this.marketsRoot);

    await this.waitForVisible(this.marketsList);
  }

  // Market categories

  async selectWatchlist(): Promise<void> {
    await this.click(this.watchlistTab);
  }

  async selectStocks(): Promise<void> {
    await this.click(this.stocksTab);
  }

  async selectCrypto(): Promise<void> {
    await this.click(this.cryptoTab);
  }

  // Instrument interactions

  async verifyAsset(symbol: string): Promise<void> {
    await this.waitForVisible(this.asset(symbol));
  }

  async selectAsset(symbol: string): Promise<void> {
    await this.click(this.asset(symbol));
  }

  async getAssetPrice(symbol: string): Promise<string> {
    const locator = this.assetPrice(symbol);

    await this.waitForVisible(locator);

    return await $(locator).getText();
  }

  async getAssetChange(symbol: string): Promise<string> {
    const locator = this.assetChange(symbol);

    await this.waitForVisible(locator);

    return await $(locator).getText();
  }

  async isAssetDisplayed(symbol: string): Promise<boolean> {
    return await $(this.asset(symbol)).isDisplayed();
  }

  async getAssetName(symbol: string, expectedName: string): Promise<string> {
    const row = await $(this.asset(symbol));

    const name = await row.$(
      `.//android.widget.TextView[@text="${expectedName}"]`,
    );

    await name.waitForDisplayed();

    return await name.getText();
  }

  async getAssetSymbol(symbol: string): Promise<string> {
    const row = await $(this.asset(symbol));

    const symbolElement = await row.$(
      `.//android.widget.TextView[@text="${symbol}"]`,
    );

    await symbolElement.waitForDisplayed();

    return await symbolElement.getText();
  }
}
