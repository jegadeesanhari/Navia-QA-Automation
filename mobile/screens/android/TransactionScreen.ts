import { BaseScreen } from "../BaseScreen";
import { $, $$, driver, expect } from "@wdio/globals";

export class TransactionsScreen extends BaseScreen {
  private readonly root = "id=transactions.root";

  private readonly searchField = "id=transactions.searchField";

  private readonly allFilter = "id=transactions.filter.all";

  private readonly moneyInFilter = "id=transactions.filter.in";

  private readonly moneyOutFilter = "id=transactions.filter.out";

  private readonly list = "id=transactions.list";

  private readonly count = "id=transactions.count";

  private readonly loadMore = "id=transactions.loadMore";

  // Screen validation

  async verifyTransactionsScreen(): Promise<void> {
    await this.waitForVisible(this.root);

    await this.waitForVisible(this.searchField);

    console.log("Transactions screen validated");
  }

  // Search functionality

  async searchTransaction(value: string): Promise<void> {
    await this.clearAndFill(this.searchField, value);

    console.log(`Searching transactions: ${value}`);
  }

  async clearSearch(): Promise<void> {
    const element = await $(this.searchField);

    await element.clearValue();
  }

  // Transaction filters

  async selectAll(): Promise<void> {
    await this.click(this.allFilter);
  }

  async selectMoneyIn(): Promise<void> {
    await this.click(this.moneyInFilter);
  }

  async selectMoneyOut(): Promise<void> {
    await this.click(this.moneyOutFilter);
  }

  // Transaction count

  async getTransactionCount(): Promise<number> {
    const text = await this.getText(this.count);

    const match = text.match(/\d[\d,]*/);

    if (!match) {
      throw new Error(`Invalid transaction count: ${text}`);
    }

    return Number(match[0].replace(/,/g, ""));
  }

  // Dynamic transaction rows

  private transactionRows(): string {
    return '//*[starts-with(@resource-id,"transactions.row.")]';
  }

  async getTransactionIds(): Promise<string[]> {
    const rows = await $$(this.transactionRows());

    const ids: string[] = [];

    for (const row of rows) {
      const id = await row.getAttribute("resource-id");

      if (id) {
        ids.push(id);
      }
    }

    return [...new Set(ids)];
  }

  // Retrieve all text belonging to a transaction

  async getTransactionDetails(transactionId: string): Promise<string[]> {
    const row = await $(`id=${transactionId}`);

    await row.waitForDisplayed();

    const textElements = await row.$$(".//android.widget.TextView");

    const details: string[] = [];

    for (const element of textElements) {
      const text = await element.getText();

      if (text.trim()) {
        details.push(text.trim());
      }
    }

    return details;
  }

  // Identify a newly created transaction

  async waitForNewTransaction(previousIds: string[]): Promise<string> {
    let newTransactionId: string | undefined;

    await driver.waitUntil(
      async () => {
        const currentIds = await this.getTransactionIds();

        newTransactionId = currentIds.find((id) => !previousIds.includes(id));

        return Boolean(newTransactionId);
      },
      {
        timeout: 15000,

        interval: 500,

        timeoutMsg: "New transaction was not found",
      },
    );

    if (!newTransactionId) {
      throw new Error("New transaction ID missing");
    }

    return newTransactionId;
  }

  // Validate transaction description

  async verifyTransactionDescription(
    transactionId: string,
    expectedDescription: string,
  ): Promise<void> {
    const details = await this.getTransactionDetails(transactionId);

    expect(details.join(" ")).toContain(expectedDescription);
  }

  // Pagination

  async isLoadMoreAvailable(): Promise<boolean> {
    return await $(this.loadMore).isDisplayed();
  }

  async clickLoadMore(): Promise<void> {
    await this.click(this.loadMore);
  }
}
