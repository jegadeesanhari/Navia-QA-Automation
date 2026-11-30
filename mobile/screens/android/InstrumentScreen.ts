import { BaseScreen } from "../BaseScreen";
import { $ } from "@wdio/globals";

export class InstrumentScreen extends BaseScreen {
  private readonly root = "id=asset.root";

  private readonly symbol = "id=asset.symbol";

  private readonly price = "id=asset.price";

  private readonly change = "id=asset.change";

  private readonly buyButton = "id=asset.buyButton";

  private readonly sellButton = "id=asset.sellButton";

  private readonly marketCap = "id=asset.stat.marketCap";

  private readonly volume = "id=asset.stat.volume";

  private readonly high = "id=asset.stat.high";

  private readonly low = "id=asset.stat.low";

  async verifyInstrumentScreen(): Promise<void> {
    await this.waitForVisible(this.root);

    await this.waitForVisible(this.symbol);

    await this.waitForVisible(this.price);
  }

  async getSymbol(): Promise<string> {
    await this.waitForVisible(this.symbol);

    return await $(this.symbol).getText();
  }

  async getPrice(): Promise<string> {
    await this.waitForVisible(this.price);

    return await $(this.price).getText();
  }

  async getChange(): Promise<string> {
    await this.waitForVisible(this.change);

    return await $(this.change).getText();
  }

  async clickBuy(): Promise<void> {
    await this.click(this.buyButton);
  }

  async clickSell(): Promise<void> {
    await this.click(this.sellButton);
  }

  async getMarketCap(): Promise<string> {
    return await $(this.marketCap).getText();
  }

  async getVolume(): Promise<string> {
    return await $(this.volume).getText();
  }

  async getHigh(): Promise<string> {
    return await $(this.high).getText();
  }

  async getLow(): Promise<string> {
    return await $(this.low).getText();
  }
}
