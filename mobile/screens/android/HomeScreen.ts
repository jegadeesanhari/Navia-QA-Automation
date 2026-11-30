import { BaseScreen } from "../BaseScreen";
import { $, driver } from "@wdio/globals";

export class HomeScreen extends BaseScreen {
  private readonly homeRoot = "id=home.root";

  private readonly totalBalance = "id=home.totalBalance";

  private readonly buildBadge = "id=build.badge";

  private readonly marketsTab = "id=tabBar.markets";

  private readonly homeTab = "id=tabBar.home";

  private readonly backButton = "id=nav.back";

  private readonly assetRoot = "id=asset.root";

  private readonly portfolioTab = "id=tabBar.portfolio";

  private readonly seeAllActivity = "id=home.seeAllActivity";

  async navigateToMarkets(): Promise<void> {
    await this.click(this.marketsTab);
  }

  async returnToHome(): Promise<void> {
    // Wait for a recognizable post-login screen

    await driver.waitUntil(
      async () => {
        return (
          (await $(this.marketsTab).isDisplayed()) ||
          (await $(this.backButton).isDisplayed())
        );
      },
      {
        timeout: 20000,
        interval: 500,
        timeoutMsg: "Post-login navigation is unavailable",
      },
    );

    // Return from nested screens to main navigation

    for (let attempt = 0; attempt < 5; attempt++) {
      if (await $(this.marketsTab).isDisplayed()) {
        break;
      }

      if (await $(this.backButton).isDisplayed()) {
        console.log("Nested screen detected. Navigating back.");

        await this.click(this.backButton);

        await driver.waitUntil(
          async () => {
            return (
              (await $(this.marketsTab).isDisplayed()) ||
              (await $(this.backButton).isDisplayed())
            );
          },
          {
            timeout: 10000,
            interval: 500,
          },
        );
      } else {
        break;
      }
    }

    await this.waitForVisible(this.marketsTab);

    await this.click(this.homeTab);

    await this.verifyHomeScreen();
  }

  async verifyHomeScreen(): Promise<void> {
    await this.waitForVisible(this.homeRoot);

    await this.waitForVisible(this.marketsTab);

    await this.verifyVisible(this.homeRoot);

    await driver.waitUntil(
      async () => {
        return !(await $(this.assetRoot).isDisplayed());
      },
      {
        timeout: 10000,
        interval: 500,
        timeoutMsg: "Asset Details screen is still active",
      },
    );
  }

  async getTotalBalance(): Promise<string> {
    return await this.getText(this.totalBalance);
  }

  async getBuildProfile(): Promise<string> {
    return await this.getText(this.buildBadge);
  }

  async navigateToPortfolio(): Promise<void> {
    await this.click(this.portfolioTab);

    console.log("Navigated to Portfolio");
  }

  async navigateToTransactions(): Promise<void> {
    await this.click(this.seeAllActivity);

    await this.waitForVisible("id=transactions.root");

    console.log("Navigated to Transactions");
  }
}
