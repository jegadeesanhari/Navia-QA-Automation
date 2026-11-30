import { $, expect } from "@wdio/globals";
import { BaseScreen } from "../BaseScreen";

export class AssetScreen extends BaseScreen {
  // Locators

  private readonly root = "id=asset.root";

  private readonly companyName = "id=asset.symbol";

  private readonly price = "id=asset.price";

  private readonly change = "id=asset.change";

  private readonly buyButton = "id=asset.buyButton";

  private readonly sellButton = "id=asset.sellButton";

  private readonly backButton = "id=nav.back";

  // Dynamic locator

  private symbol(symbol: string): string {
    return `//*[@resource-id="asset.root"]//android.widget.TextView[@text="${symbol}"]`;
  }

  // Screen validation

  async verifyAssetScreen(): Promise<void> {
    await this.waitForVisible(this.root);
  }

  async verifyInstrument(symbol: string, companyName: string): Promise<void> {
    await this.waitForVisible(this.symbol(symbol));

    await expect($(this.companyName)).toHaveText(companyName);

    console.log(`${symbol} - ${companyName} validated`);
  }

  // Retrieve asset information

  async getAssetPrice(): Promise<string> {
    await this.waitForVisible(this.price);

    return await $(this.price).getText();
  }

  async getAssetChange(): Promise<string> {
    await this.waitForVisible(this.change);

    return await $(this.change).getText();
  }

  // Trading button validation

  async verifyTradingButtons(): Promise<void> {
    await expect($(this.buyButton)).toBeDisplayed();

    await expect($(this.buyButton)).toBeEnabled();

    await expect($(this.sellButton)).toBeDisplayed();

    await expect($(this.sellButton)).toBeEnabled();
  }

  // Trading interactions

  async clickBuy(): Promise<void> {
    await this.click(this.buyButton);
  }

  async clickSell(): Promise<void> {
    await this.click(this.sellButton);
  }

  async navigateBack(): Promise<void> {
    await this.click(this.backButton);
  }

  async navigateBackToMarkets(): Promise<void> {
    await this.click("id=nav.back");

    await this.waitForVisible("id=tabBar.markets");

    console.log("Returned from Asset Details to Markets");
  }
}
