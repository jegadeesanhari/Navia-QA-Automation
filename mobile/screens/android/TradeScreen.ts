import { BaseScreen } from "../BaseScreen";
import { $ } from "@wdio/globals";

export class TradeScreen extends BaseScreen {
  private readonly orderRoot = "id=order.root";

  private readonly buySide = "id=order.side.buy";

  private readonly sellSide = "id=order.side.sell";

  private readonly marketType = "id=order.type.market";

  private readonly limitType = "id=order.type.limit";

  private readonly qtyIncrement = "id=order.qtyStepper.increment";

  private readonly qtyDecrement = "id=order.qtyStepper.decrement";

  private readonly qtyValue = "id=order.qtyStepper.value";

  private readonly limitPriceField = "id=order.limitPriceField";

  private readonly referencePrice = "id=order.refPrice";

  private readonly estimatedTotal = "id=order.estTotal";

  private readonly warning = "id=order.warning";

  private readonly reviewButton = "id=order.reviewButton";

  private readonly confirmSheet = "id=order.confirmSheet";

  private readonly placeButton = "id=order.placeButton";

  private readonly statusToast = "id=order.statusToast";

  // Screen validation

  async verifyTradeScreen(): Promise<void> {
    await this.waitForVisible(this.orderRoot);
  }

  // Order side

  async selectBuy(): Promise<void> {
    await this.click(this.buySide);
  }

  async selectSell(): Promise<void> {
    await this.click(this.sellSide);
  }

  // Order type

  async selectMarketOrder(): Promise<void> {
    await this.click(this.marketType);
  }

  async selectLimitOrder(): Promise<void> {
    await this.click(this.limitType);
  }

  // Quantity

  async increaseQuantity(): Promise<void> {
    await this.click(this.qtyIncrement);
  }

  async decreaseQuantity(): Promise<void> {
    await this.click(this.qtyDecrement);
  }

  async getQuantity(): Promise<string> {
    await this.waitForVisible(this.qtyValue);

    return await $(this.qtyValue).getText();
  }

  // Price

  async enterLimitPrice(price: string): Promise<void> {
    await this.waitForVisible(this.limitPriceField);

    await $(this.limitPriceField).setValue(price);
  }

  async getReferencePrice(): Promise<string> {
    await this.waitForVisible(this.referencePrice);

    return await $(this.referencePrice).getText();
  }

  async getEstimatedTotal(): Promise<string> {
    await this.waitForVisible(this.estimatedTotal);

    return await $(this.estimatedTotal).getText();
  }

  // Order review and confirmation

  async reviewOrder(): Promise<void> {
    await this.click(this.reviewButton);

    await this.waitForVisible(this.confirmSheet);
  }

  async placeOrder(): Promise<void> {
    await this.click(this.placeButton);
  }

  // Order results

  async getOrderStatus(): Promise<string> {
    await this.waitForVisible(this.statusToast);

    return await $(this.statusToast).getText();
  }

  async getWarning(): Promise<string> {
    await this.waitForVisible(this.warning);

    return await $(this.warning).getText();
  }

  async isReviewEnabled(): Promise<boolean> {
    await this.waitForVisible(this.reviewButton);

    return await $(this.reviewButton).isEnabled();
  }

  async isWarningDisplayed(): Promise<boolean> {
    return await $(this.warning).isDisplayed();
  }

  async isBuySelected(): Promise<boolean> {
    return (await $(this.buySide).getAttribute("selected")) === "true";
  }

  async isSellSelected(): Promise<boolean> {
    return (await $(this.sellSide).getAttribute("selected")) === "true";
  }
}
