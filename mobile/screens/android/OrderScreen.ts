import { $, expect } from "@wdio/globals";
import { BaseScreen } from "../BaseScreen";

export class OrderScreen extends BaseScreen {
  // Screen locators

  private readonly root = "id=order.root";

  private readonly buySide = "id=order.side.buy";

  private readonly sellSide = "id=order.side.sell";

  private readonly marketType = "id=order.type.market";

  private readonly limitType = "id=order.type.limit";

  private readonly quantityIncrement = "id=order.qtyStepper.increment";

  private readonly quantityDecrement = "id=order.qtyStepper.decrement";

  private readonly quantityValue = "id=order.qtyStepper.value";

  private readonly referencePrice = "id=order.refPrice";

  private readonly estimatedTotal = "id=order.estTotal";

  private readonly reviewButton = "id=order.reviewButton";

  private readonly confirmationSheet = "id=order.confirmSheet";

  private readonly placeOrderButton = "id=order.placeButton";

  private readonly limitPriceField = "id=order.limitPriceField";

  private readonly statusToast = "id=order.statusToast";

  private readonly backButton = "id=nav.back";

  // Dynamic locator

  private orderTitle(symbol: string): string {
    return `//*[@resource-id="order.root"]//android.widget.TextView[@text="Order · ${symbol}"]`;
  }

  private confirmationTitle(side: "Buy" | "Sell", symbol: string): string {
    return `//*[@resource-id="order.confirmSheet"]//android.widget.TextView[@text="${side} ${symbol}"]`;
  }

  private confirmationValue(label: string): string {
    return `//*[@resource-id="order.confirmSheet"]//android.widget.TextView[@text="${label}"]/following-sibling::android.widget.TextView[1]`;
  }

  // Screen validation

  async verifyOrderScreen(symbol: string): Promise<void> {
    await this.waitForVisible(this.root);

    await expect($(this.orderTitle(symbol))).toBeDisplayed();

    console.log(`Order screen validated for ${symbol}`);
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

  // Quantity management

  async getQuantity(): Promise<number> {
    await this.waitForVisible(this.quantityValue);

    const quantity = await $(this.quantityValue).getText();

    return Number(quantity);
  }

  async increaseQuantity(): Promise<void> {
    await this.click(this.quantityIncrement);
  }

  async decreaseQuantity(): Promise<void> {
    await this.click(this.quantityDecrement);
  }

  async verifyQuantity(expectedQuantity: number): Promise<void> {
    await expect($(this.quantityValue)).toHaveText(String(expectedQuantity));
  }

  // Price information

  async getReferencePrice(): Promise<string> {
    await this.waitForVisible(this.referencePrice);

    return await $(this.referencePrice).getText();
  }

  async getEstimatedTotal(): Promise<string> {
    await this.waitForVisible(this.estimatedTotal);

    return await $(this.estimatedTotal).getText();
  }

  // Limit price management

  async enterLimitPrice(price: string): Promise<void> {
    await this.clearAndFill(this.limitPriceField, price);
  }

  async getLimitPrice(): Promise<string> {
    return await this.getText(this.limitPriceField);
  }

  // Review button

  async isReviewEnabled(): Promise<boolean> {
    await this.waitForVisible(this.reviewButton);

    return await $(this.reviewButton).isEnabled();
  }

  async reviewOrder(): Promise<void> {
    await expect($(this.reviewButton)).toBeEnabled();

    await this.click(this.reviewButton);
  }

  // Order confirmation

  async verifyConfirmationSheet(): Promise<void> {
    await this.waitForVisible(this.confirmationSheet);

    await this.waitForVisible(this.placeOrderButton);

    await expect($(this.placeOrderButton)).toBeEnabled();
  }

  async verifyConfirmationDetails(
    side: "Buy" | "Sell",
    symbol: string,
    quantity: number,
  ): Promise<void> {
    await this.verifyConfirmationSheet();

    await expect($(this.confirmationTitle(side, symbol))).toBeDisplayed();

    await expect($(this.confirmationValue("Quantity"))).toHaveText(
      String(quantity),
    );

    console.log(`Confirmation validated: ${side} ${quantity} ${symbol}`);
  }

  async getConfirmationPrice(): Promise<string> {
    return await this.getText(this.confirmationValue("Price"));
  }

  async getConfirmationTotal(): Promise<string> {
    return await this.getText(this.confirmationValue("Total"));
  }

  // Order submission

  async placeOrder(): Promise<void> {
    await expect($(this.placeOrderButton)).toBeEnabled();

    await this.click(this.placeOrderButton);
  }

  // Order status

  async getOrderStatus(): Promise<string> {
    return await this.getText(this.statusToast);
  }

  async verifyOrderStatus(expectedStatus: string): Promise<void> {
    await expect($(this.statusToast)).toHaveText(expectedStatus);

    console.log(`Order status validated: ${expectedStatus}`);
  }

  async verifyConfirmationDismissed(): Promise<void> {
    await $(this.confirmationSheet).waitForDisplayed({
      reverse: true,
      timeout: 10000,
    });
  }

  // Navigation

  async navigateBack(): Promise<void> {
    await this.click(this.backButton);
  }

  async clearLimitPrice(): Promise<void> {
    await this.waitForVisible(this.limitPriceField);

    await $(this.limitPriceField).clearValue();
  }

  async verifyReviewEnabled(expected: boolean): Promise<void> {
    await this.waitForVisible(this.reviewButton);

    if (expected) {
      await expect($(this.reviewButton)).toBeEnabled();
    } else {
      await expect($(this.reviewButton)).toBeDisabled();
    }
  }

  async placeOrderRapidly(tapCount: number = 3): Promise<void> {
    const button = await $("id=order.placeButton");

    await button.waitForDisplayed();
    await button.waitForEnabled();

    const rect = await driver.getElementRect(button.elementId);

    const x = Math.round(rect.x + rect.width / 2);
    const y = Math.round(rect.y + rect.height / 2);

    const actions = [];

    for (let i = 0; i < tapCount; i++) {
      actions.push(
        {
          type: "pointerMove" as const,
          duration: 0,
          x,
          y,
        },
        {
          type: "pointerDown" as const,
          button: 0,
        },
        {
          type: "pause" as const,
          duration: 30,
        },
        {
          type: "pointerUp" as const,
          button: 0,
        },
        {
          type: "pause" as const,
          duration: 30,
        },
      );
    }

    await driver.performActions([
      {
        type: "pointer",
        id: "finger1",
        parameters: {
          pointerType: "touch",
        },
        actions,
      },
    ]);

    await driver.releaseActions();

    console.log(`Rapid submission attempted: ${tapCount} taps`);
  }
}
