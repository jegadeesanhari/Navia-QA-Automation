import { driver } from "@wdio/globals";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";

import { AuthenticationHelper } from "../../helpers/android/AuthenticationHelper";

import { HomeScreen } from "../../screens/android/HomeScreen";

import { MarketsScreen } from "../../screens/android/MarketsScreen";

import { marketData } from "../../../shared/test-data/market.data";

import { MarketValidator } from "../../../shared/utils/MarketValidator";

import { AllureReporter } from "../../../shared/utils/AllureReporter";

describe("Android - Markets", () => {
  const authentication = new AuthenticationHelper();
  const homeScreen = new HomeScreen();
  const marketsScreen = new MarketsScreen();

  // Reusable evidence capture

  async function captureEvidence(
    fileName: string,
    description: string,
  ): Promise<void> {
    const screenshot = await driver.saveScreenshot(
      `evidence/android/${fileName}.png`,
    );

    const xml = await driver.getPageSource();

    writeFileSync(`evidence/android/${fileName}.xml`, xml, "utf-8");

    AllureReporter.attachScreenshot(description, screenshot.toString("base64"));

    AllureReporter.attachXml(`${description} - UI hierarchy`, xml);
  }

  beforeEach(async () => {
    const appPackage = process.env.ANDROID_APP_PACKAGE;

    if (!appPackage) {
      throw new Error("ANDROID_APP_PACKAGE is missing");
    }

    await AllureReporter.step("Restart application", async () => {
      await driver.terminateApp(appPackage);

      await driver.activateApp(appPackage);
    });

    await AllureReporter.step(
      "Authenticate customer before accessing Markets",
      async () => {
        await authentication.login();
      },
    );
  });

  it("A03 - Verify market quotes and instrument mapping", async () => {
    AllureReporter.configureTest(
      "Market Data",
      "Market quotes and instrument mapping",
      "Verify that stock and cryptocurrency instruments " +
        "are mapped to the correct symbols and names, " +
        "display valid market prices and percentage changes, " +
        "appear in their respective categories, and support " +
        "simulated market price refresh.",
      "critical",
    );

    const validationResults: {
      category: string;
      expectedSymbol: string;
      actualSymbol: string;
      expectedName: string;
      actualName: string;
      price: string;
      percentageChange: string;
      status: string;
    }[] = [];

    // Step 1: Navigate to Markets

    await AllureReporter.step(
      "Navigate to Markets and verify market screen is displayed",
      async () => {
        await homeScreen.navigateToMarkets();

        await marketsScreen.verifyMarketsScreen();

        console.log("Markets screen validated");
      },
    );

    // Step 2: Select Stocks

    await AllureReporter.step("Select Stocks instrument category", async () => {
      await marketsScreen.selectStocks();

      console.log("Stocks category selected");
    });

    // Step 3: Validate stock instruments

    for (const stock of marketData.stocks) {
      await AllureReporter.step(
        `Validate stock instrument: ${stock.symbol} - ${stock.name}`,
        async () => {
          await marketsScreen.verifyAsset(stock.symbol);

          const actualSymbol = await marketsScreen.getAssetSymbol(stock.symbol);

          const actualName = await marketsScreen.getAssetName(
            stock.symbol,
            stock.name,
          );

          const price = await marketsScreen.getAssetPrice(stock.symbol);

          const change = await marketsScreen.getAssetChange(stock.symbol);

          await AllureReporter.step(
            `Verify instrument symbol: Expected ${stock.symbol}, Actual ${actualSymbol}`,
            async () => {
              assert.equal(actualSymbol, stock.symbol);
            },
          );

          await AllureReporter.step(
            `Verify instrument name: Expected ${stock.name}, Actual ${actualName}`,
            async () => {
              assert.equal(actualName, stock.name);
            },
          );

          await AllureReporter.step(
            `Validate ${stock.symbol} market price format and positive value: ${price}`,
            async () => {
              MarketValidator.validatePrice(price);
            },
          );

          await AllureReporter.step(
            `Validate ${stock.symbol} percentage change format: ${change}`,
            async () => {
              MarketValidator.validatePercentage(change);
            },
          );

          validationResults.push({
            category: "Stocks",
            expectedSymbol: stock.symbol,
            actualSymbol,
            expectedName: stock.name,
            actualName,
            price,
            percentageChange: change,
            status: "Passed",
          });

          console.log(`${actualSymbol} | ${actualName} | ${price} | ${change}`);
        },
      );
    }

    // Step 4: Verify Crypto instruments are excluded

    await AllureReporter.step(
      "Verify cryptocurrency instruments are excluded from Stocks",
      async () => {
        for (const crypto of marketData.crypto) {
          const displayed = await marketsScreen.isAssetDisplayed(crypto.symbol);

          await AllureReporter.step(
            `Verify ${crypto.symbol} visibility: Expected false, Actual ${displayed}`,
            async () => {
              assert.equal(
                displayed,
                false,
                `${crypto.symbol} should not appear in Stocks`,
              );
            },
          );
        }

        console.log("Stocks category filtering validated");
      },
    );

    // Step 5: Capture initial market prices

    const initialPrices = new Map<string, string>();

    await AllureReporter.step(
      "Capture initial stock market prices for refresh validation",
      async () => {
        for (const stock of marketData.stocks) {
          initialPrices.set(
            stock.symbol,
            await marketsScreen.getAssetPrice(stock.symbol),
          );
        }

        AllureReporter.attachJson(
          "Initial stock market prices",
          Object.fromEntries(initialPrices),
        );
      },
    );

    // Step 6: Verify simulated price refresh

    await AllureReporter.step(
      "Verify at least one monitored stock price refreshes within 30 seconds",
      async () => {
        await driver.waitUntil(
          async () => {
            for (const stock of marketData.stocks) {
              const currentPrice = await marketsScreen.getAssetPrice(
                stock.symbol,
              );

              MarketValidator.validatePrice(currentPrice);

              if (currentPrice !== initialPrices.get(stock.symbol)) {
                const refreshDetails = {
                  symbol: stock.symbol,
                  previousPrice: initialPrices.get(stock.symbol),
                  refreshedPrice: currentPrice,
                  priceChanged: true,
                };

                AllureReporter.attachJson(
                  "Market price refresh evidence",
                  refreshDetails,
                );

                console.log(
                  `${stock.symbol} price refreshed: ` +
                    `${initialPrices.get(stock.symbol)} -> ${currentPrice}`,
                );

                return true;
              }
            }

            return false;
          },
          {
            timeout: 30000,
            interval: 1000,
            timeoutMsg: "No monitored stock price changed within 30 seconds",
          },
        );
      },
    );

    // Step 7: Capture Stocks evidence

    await AllureReporter.step(
      "Capture validated stock market evidence",
      async () => {
        await captureEvidence(
          "A03-stocks",
          "Stock instruments and market quotes",
        );
      },
    );

    // Step 8: Select Crypto

    await AllureReporter.step(
      "Select Cryptocurrency instrument category",
      async () => {
        await marketsScreen.selectCrypto();

        console.log("Crypto category selected");
      },
    );

    // Step 9: Validate Crypto instruments

    for (const crypto of marketData.crypto) {
      await AllureReporter.step(
        `Validate cryptocurrency: ${crypto.symbol} - ${crypto.name}`,
        async () => {
          await marketsScreen.verifyAsset(crypto.symbol);

          const actualSymbol = await marketsScreen.getAssetSymbol(
            crypto.symbol,
          );

          const actualName = await marketsScreen.getAssetName(
            crypto.symbol,
            crypto.name,
          );

          const price = await marketsScreen.getAssetPrice(crypto.symbol);

          const change = await marketsScreen.getAssetChange(crypto.symbol);

          await AllureReporter.step(
            `Verify instrument symbol: Expected ${crypto.symbol}, Actual ${actualSymbol}`,
            async () => {
              assert.equal(actualSymbol, crypto.symbol);
            },
          );

          await AllureReporter.step(
            `Verify instrument name: Expected ${crypto.name}, Actual ${actualName}`,
            async () => {
              assert.equal(actualName, crypto.name);
            },
          );

          await AllureReporter.step(
            `Validate ${crypto.symbol} market price format and positive value: ${price}`,
            async () => {
              MarketValidator.validatePrice(price);
            },
          );

          await AllureReporter.step(
            `Validate ${crypto.symbol} percentage change format: ${change}`,
            async () => {
              MarketValidator.validatePercentage(change);
            },
          );

          validationResults.push({
            category: "Crypto",
            expectedSymbol: crypto.symbol,
            actualSymbol,
            expectedName: crypto.name,
            actualName,
            price,
            percentageChange: change,
            status: "Passed",
          });

          console.log(`${actualSymbol} | ${actualName} | ${price} | ${change}`);
        },
      );
    }

    // Step 10: Verify Stocks are excluded

    await AllureReporter.step(
      "Verify stock instruments are excluded from Cryptocurrency",
      async () => {
        for (const stock of marketData.stocks) {
          const displayed = await marketsScreen.isAssetDisplayed(stock.symbol);

          await AllureReporter.step(
            `Verify ${stock.symbol} visibility: Expected false, Actual ${displayed}`,
            async () => {
              assert.equal(
                displayed,
                false,
                `${stock.symbol} should not appear in Crypto`,
              );
            },
          );
        }

        console.log("Crypto category filtering validated");
      },
    );

    // Step 11: Capture Crypto evidence

    await AllureReporter.step(
      "Capture validated cryptocurrency market evidence",
      async () => {
        await captureEvidence(
          "A03-crypto",
          "Cryptocurrency instruments and market quotes",
        );
      },
    );

    // Business validation attachments

    AllureReporter.attachJson(
      "Instrument validation results",
      validationResults,
    );

    AllureReporter.attachText(
      "Business validation summary",
      [
        `Stock instruments validated: ${marketData.stocks.length}`,
        `Cryptocurrency instruments validated: ${marketData.crypto.length}`,
        `Total instruments validated: ${validationResults.length}`,
        "Instrument symbol mapping: Passed",
        "Instrument name mapping: Passed",
        "Market price format: Passed",
        "Positive market price validation: Passed",
        "Percentage change format: Passed",
        "Stock category filtering: Passed",
        "Cryptocurrency category filtering: Passed",
        "Simulated stock price refresh: Passed",
      ].join("\n"),
    );

    console.log("A03 - Market quotes validation successful");
  });
});
