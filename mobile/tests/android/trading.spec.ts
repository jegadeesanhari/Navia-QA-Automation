import { AllureReporter } from "../../../shared/utils/AllureReporter";
import { TradingCalculator } from "../../../shared/utils/TradingCalculator";

import { MarketValidator } from "../../../shared/utils/MarketValidator";

import { driver, $, expect } from "@wdio/globals";

import { execFileSync } from "node:child_process";

import { OrderScreen } from "../../screens/android/OrderScreen";
import { writeFileSync } from "node:fs";

import { AuthenticationHelper } from "../../helpers/android/AuthenticationHelper";

import { HomeScreen } from "../../screens/android/HomeScreen";

import { MarketsScreen } from "../../screens/android/MarketsScreen";

import { AssetScreen } from "../../screens/android/AssetScreen";

describe("Android - Trading", () => {
  const authentication = new AuthenticationHelper();

  const homeScreen = new HomeScreen();

  const marketsScreen = new MarketsScreen();

  const assetScreen = new AssetScreen();

  const orderScreen = new OrderScreen();

  beforeEach(async () => {
    const appPackage = process.env.ANDROID_APP_PACKAGE;

    if (!appPackage) {
      throw new Error("ANDROID_APP_PACKAGE is missing");
    }

    const appActivity = process.env.ANDROID_APP_ACTIVITY || ".MainActivity";

    const profile = process.env.CHAOSBANK_PROFILE || "clean";
    const defects = process.env.CHAOSBANK_DEFECTS || "";

    const udid = process.env.ANDROID_UDID;

    if (!udid) {
      throw new Error("ANDROID_UDID is missing");
    }

    // Stop the application
    execFileSync("adb", ["-s", udid, "shell", "am", "force-stop", appPackage]);

    // Prepare application launch arguments
    const launchArgs = [
      "-s",
      udid,
      "shell",
      "am",
      "start",
      "-W",
      "-n",
      `${appPackage}/${appActivity}`,
      "--es",
      "CHAOSBANK_PROFILE",
      profile,
    ];

    // Add defect configuration if specified
    if (defects) {
      launchArgs.push("--es", "CHAOSBANK_DEFECTS", defects);
    }

    // Launch application with selected configuration
    const launchOutput = execFileSync("adb", launchArgs, {
      encoding: "utf-8",
    });

    console.log(launchOutput);
    console.log(`Application profile: ${profile}`);
    console.log(`Requested defects: ${defects || "None"}`);
    AllureReporter.attachText(
      "Requested launch configuration",
      `Profile: ${profile}\nDefects: ${defects || "None"}`,
    );

    // Existing authentication and navigation flow
    await AllureReporter.step(`Complete customer authentication`, async () => {
      await authentication.login();
    });

    await AllureReporter.step(`Navigate to Markets`, async () => {
      await homeScreen.navigateToMarkets();
    });

    await AllureReporter.step(`Verify Markets screen`, async () => {
      await marketsScreen.verifyMarketsScreen();
    });

    await AllureReporter.step(`Select Stocks category`, async () => {
      await marketsScreen.selectStocks();
    });

    await AllureReporter.step(
      `Verify instrument is displayed: AAPL`,
      async () => {
        await marketsScreen.verifyAsset("AAPL");
      },
    );

    await AllureReporter.step(`Open instrument: AAPL`, async () => {
      await marketsScreen.selectAsset("AAPL");
    });

    await AllureReporter.step(`Verify asset details screen`, async () => {
      await assetScreen.verifyAssetScreen();
    });
  });

  it("A04 - Validate instrument and trading side selection", async () => {
    AllureReporter.configureTest(
      "Trading",
      "Instrument and trading side",
      "Verify instrument identity and Buy/Sell confirmation mapping.",
      "critical",
    );
    await AllureReporter.step(
      `Verify instrument identity: AAPL, Apple Inc.`,
      async () => {
        await assetScreen.verifyInstrument("AAPL", "Apple Inc.");
      },
    );

    await AllureReporter.step(
      `Verify Buy and Sell buttons are available`,
      async () => {
        await assetScreen.verifyTradingButtons();
      },
    );

    await AllureReporter.step(`Open Buy order`, async () => {
      await assetScreen.clickBuy();
    });

    await AllureReporter.step(
      `Verify order screen instrument: AAPL`,
      async () => {
        await orderScreen.verifyOrderScreen("AAPL");
      },
    );

    await AllureReporter.step(`Select Buy side`, async () => {
      await orderScreen.selectBuy();
    });

    await AllureReporter.step(`Select Market order type`, async () => {
      await orderScreen.selectMarketOrder();
    });

    await AllureReporter.step(`Verify order quantity equals: 1`, async () => {
      await orderScreen.verifyQuantity(1);
    });

    await AllureReporter.step(`Open order confirmation`, async () => {
      await orderScreen.reviewOrder();
    });

    await AllureReporter.step(
      `Verify confirmation side, symbol and quantity: Buy, AAPL, 1`,
      async () => {
        await orderScreen.verifyConfirmationDetails("Buy", "AAPL", 1);
      },
    );

    await AllureReporter.step("Capture evidence: A04-buy-side", async () => {
      const screenshot = await driver.saveScreenshot(
        "evidence/android/A04-buy-side.png",
      );
      AllureReporter.attachScreenshot(
        "A04-buy-side",
        screenshot.toString("base64"),
      );
    });

    // Close the confirmation sheet

    await driver.back();

    await AllureReporter.step(`Verify confirmation is dismissed`, async () => {
      await orderScreen.verifyConfirmationDismissed();
    });

    await AllureReporter.step(`Select Sell side`, async () => {
      await orderScreen.selectSell();
    });

    await AllureReporter.step(`Open order confirmation`, async () => {
      await orderScreen.reviewOrder();
    });

    await AllureReporter.step(
      `Verify confirmation side, symbol and quantity: Sell, AAPL, 1`,
      async () => {
        await orderScreen.verifyConfirmationDetails("Sell", "AAPL", 1);
      },
    );

    await AllureReporter.step("Capture evidence: A04-sell-side", async () => {
      const screenshot = await driver.saveScreenshot(
        "evidence/android/A04-sell-side.png",
      );
      AllureReporter.attachScreenshot(
        "A04-sell-side",
        screenshot.toString("base64"),
      );
    });

    console.log("A04 - Buy and Sell sides validated");
  });

  it("A05 - Place and validate market Buy order", async () => {
    AllureReporter.configureTest(
      "Trading",
      "Market Buy",
      "Validate market Buy quantity, financial totals and filled status.",
      "critical",
    );
    const symbol = "AAPL";

    const quantity = 2;

    await AllureReporter.step(
      `Verify instrument identity: ${symbol}, Apple Inc.`,
      async () => {
        await assetScreen.verifyInstrument(symbol, "Apple Inc.");
      },
    );

    await AllureReporter.step(`Open Buy order`, async () => {
      await assetScreen.clickBuy();
    });

    await AllureReporter.step(
      `Verify order screen instrument: ${symbol}`,
      async () => {
        await orderScreen.verifyOrderScreen(symbol);
      },
    );

    await AllureReporter.step(`Select Buy side`, async () => {
      await orderScreen.selectBuy();
    });

    await AllureReporter.step(`Select Market order type`, async () => {
      await orderScreen.selectMarketOrder();
    });

    await AllureReporter.step(`Verify order quantity equals: 1`, async () => {
      await orderScreen.verifyQuantity(1);
    });

    await AllureReporter.step(`Increase order quantity`, async () => {
      await orderScreen.increaseQuantity();
    });

    await AllureReporter.step(
      `Verify order quantity equals: ${quantity}`,
      async () => {
        await orderScreen.verifyQuantity(quantity);
      },
    );

    // Validate price format

    const referencePrice = await orderScreen.getReferencePrice();

    await AllureReporter.step(
      `Validate positive price and format: ${referencePrice}`,
      async () => {
        MarketValidator.validatePrice(referencePrice);
      },
    );

    const estimatedTotal = await orderScreen.getEstimatedTotal();

    // Calculate expected order total

    const expectedTotal = TradingCalculator.calculateOrderTotal(
      referencePrice,
      quantity,
    );

    {
      const actual = TradingCalculator.normalizePrice(estimatedTotal);
      const expected = expectedTotal;
      await AllureReporter.step(
        `Validate estimated total: Expected ${expected}, Actual ${actual}`,
        async () => {
          expect(actual).toBe(expected);
        },
      );
    }

    console.log(`Estimated total validated: $${expectedTotal}`);

    // Review order

    {
      const actual = await orderScreen.isReviewEnabled();
      const expected = true;
      await AllureReporter.step(
        `Validate Review eligibility: Expected ${expected}, Actual ${actual}`,
        async () => {
          expect(actual).toBe(expected);
        },
      );
    }

    await AllureReporter.step(`Open order confirmation`, async () => {
      await orderScreen.reviewOrder();
    });

    await AllureReporter.step(
      `Verify confirmation side, symbol and quantity: Buy, ${symbol}, ${quantity}`,
      async () => {
        await orderScreen.verifyConfirmationDetails("Buy", symbol, quantity);
      },
    );

    // Validate confirmation calculation

    const confirmationPrice = await orderScreen.getConfirmationPrice();

    const confirmationTotal = await orderScreen.getConfirmationTotal();

    await AllureReporter.step(
      `Validate positive price and format: ${confirmationPrice}`,
      async () => {
        MarketValidator.validatePrice(confirmationPrice);
      },
    );

    const expectedConfirmationTotal = TradingCalculator.calculateOrderTotal(
      confirmationPrice,
      quantity,
    );

    {
      const actual = TradingCalculator.normalizePrice(confirmationTotal);
      const expected = expectedConfirmationTotal;
      await AllureReporter.step(
        `Validate confirmation total: Expected ${expected}, Actual ${actual}`,
        async () => {
          expect(actual).toBe(expected);
        },
      );
    }

    await AllureReporter.step(
      "Capture evidence: A05-confirmation",
      async () => {
        const screenshot = await driver.saveScreenshot(
          "evidence/android/A05-confirmation.png",
        );
        AllureReporter.attachScreenshot(
          "A05-confirmation",
          screenshot.toString("base64"),
        );
      },
    );

    // Submit order

    await AllureReporter.step(`Submit order`, async () => {
      await orderScreen.placeOrder();
    });

    // Immediately validate status

    await AllureReporter.step(
      `Verify order status equals: Order filled`,
      async () => {
        await orderScreen.verifyOrderStatus("Order filled");
      },
    );

    await AllureReporter.step(
      "Capture evidence: A05-order-filled",
      async () => {
        const screenshot = await driver.saveScreenshot(
          "evidence/android/A05-order-filled.png",
        );
        AllureReporter.attachScreenshot(
          "A05-order-filled",
          screenshot.toString("base64"),
        );
      },
    );

    await AllureReporter.step(`Verify confirmation is dismissed`, async () => {
      await orderScreen.verifyConfirmationDismissed();
    });

    console.log("A05 - Market Buy order filled");
  });

  it("A06 - Place and validate market Sell order", async () => {
    AllureReporter.configureTest(
      "Trading",
      "Market Sell",
      "Establish holdings through a Buy, then validate Sell eligibility, totals and filled status.",
      "critical",
    );
    const symbol = "AAPL";
    const quantity = 1;

    await AllureReporter.step(
      `Verify instrument identity: ${symbol}, Apple Inc.`,
      async () => {
        await assetScreen.verifyInstrument(symbol, "Apple Inc.");
      },
    );

    // Establish holdings independently of A05.

    await AllureReporter.step(`Open Buy order`, async () => {
      await assetScreen.clickBuy();
    });

    await AllureReporter.step(
      `Verify order screen instrument: ${symbol}`,
      async () => {
        await orderScreen.verifyOrderScreen(symbol);
      },
    );

    await AllureReporter.step(`Select Buy side`, async () => {
      await orderScreen.selectBuy();
    });

    await AllureReporter.step(`Select Market order type`, async () => {
      await orderScreen.selectMarketOrder();
    });

    await AllureReporter.step(`Verify order quantity equals: 1`, async () => {
      await orderScreen.verifyQuantity(1);
    });

    await AllureReporter.step(`Increase order quantity`, async () => {
      await orderScreen.increaseQuantity();
    });

    await AllureReporter.step(`Verify order quantity equals: 2`, async () => {
      await orderScreen.verifyQuantity(2);
    });

    await AllureReporter.step(
      `Verify Review enabled equals: true`,
      async () => {
        await orderScreen.verifyReviewEnabled(true);
      },
    );

    await AllureReporter.step(`Open order confirmation`, async () => {
      await orderScreen.reviewOrder();
    });

    await AllureReporter.step(
      `Verify confirmation side, symbol and quantity: Buy, ${symbol}, 2`,
      async () => {
        await orderScreen.verifyConfirmationDetails("Buy", symbol, 2);
      },
    );

    await AllureReporter.step(`Submit order`, async () => {
      await orderScreen.placeOrder();
    });

    await AllureReporter.step(
      `Verify order status equals: Order filled`,
      async () => {
        await orderScreen.verifyOrderStatus("Order filled");
      },
    );

    await AllureReporter.step(
      "Capture evidence: A06-precondition-buy-filled",
      async () => {
        const screenshot = await driver.saveScreenshot(
          "evidence/android/A06-precondition-buy-filled.png",
        );
        AllureReporter.attachScreenshot(
          "A06-precondition-buy-filled",
          screenshot.toString("base64"),
        );
      },
    );

    await AllureReporter.step(`Verify confirmation is dismissed`, async () => {
      await orderScreen.verifyConfirmationDismissed();
    });

    // Return to Asset Details after Buy submission.

    await driver.waitUntil(
      async () =>
        (await $("id=asset.buyButton").isDisplayed()) ||
        (await $("id=order.root").isDisplayed()),
      {
        timeout: 15000,
        timeoutMsg: "Post-buy screen unavailable",
      },
    );

    if (await $("id=order.root").isDisplayed()) {
      await $("id=nav.back").click();
    }

    await AllureReporter.step(`Verify asset details screen`, async () => {
      await assetScreen.verifyAssetScreen();
    });

    await AllureReporter.step(
      `Verify instrument identity: ${symbol}, Apple Inc.`,
      async () => {
        await assetScreen.verifyInstrument(symbol, "Apple Inc.");
      },
    );

    // Open Market Sell order.

    await AllureReporter.step(`Open Sell order`, async () => {
      await assetScreen.clickSell();
    });

    await AllureReporter.step(
      `Verify order screen instrument: ${symbol}`,
      async () => {
        await orderScreen.verifyOrderScreen(symbol);
      },
    );

    await AllureReporter.step(`Select Sell side`, async () => {
      await orderScreen.selectSell();
    });

    await AllureReporter.step(`Select Market order type`, async () => {
      await orderScreen.selectMarketOrder();
    });

    await AllureReporter.step(
      `Verify order quantity equals: ${quantity}`,
      async () => {
        await orderScreen.verifyQuantity(quantity);
      },
    );

    // Validate Sell order eligibility.
    // AND-001: Review must be enabled for a valid Sell order.
    // No quantity refresh workaround is permitted.

    await AllureReporter.step(
      `Verify Review enabled equals: true`,
      async () => {
        try {
          await orderScreen.verifyReviewEnabled(true);
        } catch (error) {
          AllureReporter.addDefect(
            "AND-001",
            "Valid Sell Review remains disabled after successful Buy precondition.",
          );
          throw error;
        }
      },
    );

    console.log("Sell Review button enabled for valid quantity");

    // Validate estimated total.

    const referencePrice = await orderScreen.getReferencePrice();

    await AllureReporter.step(
      `Validate positive price and format: ${referencePrice}`,
      async () => {
        MarketValidator.validatePrice(referencePrice);
      },
    );

    const estimatedTotal = await orderScreen.getEstimatedTotal();

    const expectedTotal = TradingCalculator.calculateOrderTotal(
      referencePrice,
      quantity,
    );

    {
      const actual = TradingCalculator.normalizePrice(estimatedTotal);
      const expected = expectedTotal;
      await AllureReporter.step(
        `Validate estimated total: Expected ${expected}, Actual ${actual}`,
        async () => {
          expect(actual).toBe(expected);
        },
      );
    }

    console.log(`Sell estimated total validated: $${expectedTotal}`);

    // Review Sell order.

    await AllureReporter.step(`Open order confirmation`, async () => {
      await orderScreen.reviewOrder();
    });

    await AllureReporter.step(
      `Verify confirmation side, symbol and quantity: Sell, ${symbol}, ${quantity}`,
      async () => {
        await orderScreen.verifyConfirmationDetails(
          "Sell",

          symbol,

          quantity,
        );
      },
    );

    // Validate confirmation calculations.

    const confirmationPrice = await orderScreen.getConfirmationPrice();

    const confirmationTotal = await orderScreen.getConfirmationTotal();

    await AllureReporter.step(
      `Validate positive price and format: ${confirmationPrice}`,
      async () => {
        MarketValidator.validatePrice(confirmationPrice);
      },
    );

    {
      const actual = TradingCalculator.normalizePrice(confirmationTotal);
      const expected = TradingCalculator.calculateOrderTotal(
        confirmationPrice,
        quantity,
      );
      await AllureReporter.step(
        `Validate confirmation total: Expected ${expected}, Actual ${actual}`,
        async () => {
          expect(actual).toBe(expected);
        },
      );
    }

    await AllureReporter.step(
      "Capture evidence: A06-confirmation",
      async () => {
        const screenshot = await driver.saveScreenshot(
          "evidence/android/A06-confirmation.png",
        );
        AllureReporter.attachScreenshot(
          "A06-confirmation",
          screenshot.toString("base64"),
        );
      },
    );

    // Submit Sell order.

    await AllureReporter.step(`Submit order`, async () => {
      await orderScreen.placeOrder();
    });

    await AllureReporter.step(
      `Verify order status equals: Order filled`,
      async () => {
        await orderScreen.verifyOrderStatus("Order filled");
      },
    );

    await AllureReporter.step(
      "Capture evidence: A06-order-filled",
      async () => {
        const screenshot = await driver.saveScreenshot(
          "evidence/android/A06-order-filled.png",
        );
        AllureReporter.attachScreenshot(
          "A06-order-filled",
          screenshot.toString("base64"),
        );
      },
    );

    await AllureReporter.step(`Verify confirmation is dismissed`, async () => {
      await orderScreen.verifyConfirmationDismissed();
    });

    console.log("PASS: A06 - Market Sell order filled");
  });

  it("A07 - Place and validate Buy Limit order", async () => {
    AllureReporter.configureTest(
      "Trading",
      "Limit Buy",
      "Validate entered limit price and order totals; record observed order status.",
      "critical",
    );
    const symbol = "AAPL";
    const quantity = 1;

    await AllureReporter.step(
      `Verify instrument identity: ${symbol}, Apple Inc.`,
      async () => {
        await assetScreen.verifyInstrument(symbol, "Apple Inc.");
      },
    );

    await AllureReporter.step(`Open Buy order`, async () => {
      await assetScreen.clickBuy();
    });

    await AllureReporter.step(
      `Verify order screen instrument: ${symbol}`,
      async () => {
        await orderScreen.verifyOrderScreen(symbol);
      },
    );

    await AllureReporter.step(`Select Buy side`, async () => {
      await orderScreen.selectBuy();
    });

    await AllureReporter.step(`Select Limit order type`, async () => {
      await orderScreen.selectLimitOrder();
    });

    await AllureReporter.step(
      `Verify order quantity equals: ${quantity}`,
      async () => {
        await orderScreen.verifyQuantity(quantity);
      },
    );

    const referencePrice = await orderScreen.getReferencePrice();

    await AllureReporter.step(
      `Validate positive price and format: ${referencePrice}`,
      async () => {
        MarketValidator.validatePrice(referencePrice);
      },
    );

    const limitPrice = TradingCalculator.calculateBuyLimitPrice(
      referencePrice,
      10,
    );

    await AllureReporter.step(`Enter limit price: ${limitPrice}`, async () => {
      await orderScreen.enterLimitPrice(limitPrice);
    });

    {
      const actual = TradingCalculator.normalizePrice(
        await orderScreen.getLimitPrice(),
      );
      const expected = limitPrice;
      await AllureReporter.step(
        `Validate entered limit price: Expected ${expected}, Actual ${actual}`,
        async () => {
          expect(actual).toBe(expected);
        },
      );
    }

    console.log(`Reference price: ${referencePrice}`);
    console.log(`Entered limit price: $${limitPrice}`);

    const expectedTotal = TradingCalculator.calculateOrderTotal(
      limitPrice,
      quantity,
    );

    {
      const actual = TradingCalculator.normalizePrice(
        await orderScreen.getEstimatedTotal(),
      );
      const expected = expectedTotal;
      await AllureReporter.step(
        `Validate estimated total: Expected ${expected}, Actual ${actual}`,
        async () => {
          expect(actual).toBe(expected);
        },
      );
    }

    await AllureReporter.step("Capture evidence: A07-limit-entry", async () => {
      const screenshot = await driver.saveScreenshot(
        "evidence/android/A07-limit-entry.png",
      );
      AllureReporter.attachScreenshot(
        "A07-limit-entry",
        screenshot.toString("base64"),
      );
    });

    await AllureReporter.step(`Open order confirmation`, async () => {
      await orderScreen.reviewOrder();
    });

    await AllureReporter.step(
      `Verify confirmation side, symbol and quantity: Buy, ${symbol}, ${quantity}`,
      async () => {
        await orderScreen.verifyConfirmationDetails("Buy", symbol, quantity);
      },
    );

    {
      const actual = TradingCalculator.normalizePrice(
        await orderScreen.getConfirmationPrice(),
      );
      const expected = limitPrice;
      await AllureReporter.step(
        `Validate confirmation price: Expected ${expected}, Actual ${actual}`,
        async () => {
          expect(actual).toBe(expected);
        },
      );
    }

    {
      const actual = TradingCalculator.normalizePrice(
        await orderScreen.getConfirmationTotal(),
      );
      const expected = expectedTotal;
      await AllureReporter.step(
        `Validate confirmation total: Expected ${expected}, Actual ${actual}`,
        async () => {
          expect(actual).toBe(expected);
        },
      );
    }

    await AllureReporter.step(
      "Capture evidence: A07-confirmation",
      async () => {
        const screenshot = await driver.saveScreenshot(
          "evidence/android/A07-confirmation.png",
        );
        AllureReporter.attachScreenshot(
          "A07-confirmation",
          screenshot.toString("base64"),
        );
      },
    );

    await AllureReporter.step(`Submit order`, async () => {
      await orderScreen.placeOrder();
    });

    const orderStatus = await orderScreen.getOrderStatus();

    console.log(`Limit order status: ${orderStatus}`);
    AllureReporter.attachText(
      "Observed limit order status (not asserted)",
      orderStatus,
    );

    await AllureReporter.step(
      "Capture evidence: A07-order-status",
      async () => {
        const screenshot = await driver.saveScreenshot(
          "evidence/android/A07-order-status.png",
        );
        AllureReporter.attachScreenshot(
          "A07-order-status",
          screenshot.toString("base64"),
        );
      },
    );

    writeFileSync(
      "evidence/android/A07-order-status.xml",
      await driver.getPageSource(),
      "utf-8",
    );

    await AllureReporter.step(`Verify confirmation is dismissed`, async () => {
      await orderScreen.verifyConfirmationDismissed();
    });
  });

  it("A08 - Validate invalid quantity and limit price", async () => {
    AllureReporter.configureTest(
      "Trading",
      "Invalid order inputs",
      "Verify zero quantity, zero or empty limit price are rejected and valid input restores Review.",
      "critical",
    );
    await AllureReporter.step(`Open Buy order`, async () => {
      await assetScreen.clickBuy();
    });

    await AllureReporter.step(
      `Verify order screen instrument: AAPL`,
      async () => {
        await orderScreen.verifyOrderScreen("AAPL");
      },
    );

    await AllureReporter.step(`Select Buy side`, async () => {
      await orderScreen.selectBuy();
    });

    await AllureReporter.step(`Select Limit order type`, async () => {
      await orderScreen.selectLimitOrder();
    });

    // Scenario 1: Zero quantity with a valid limit price
    await AllureReporter.step(`Verify order quantity equals: 1`, async () => {
      await orderScreen.verifyQuantity(1);
    });
    await AllureReporter.step(
      `Verify Review enabled equals: true`,
      async () => {
        await orderScreen.verifyReviewEnabled(true);
      },
    );
    await AllureReporter.step(`Decrease order quantity`, async () => {
      await orderScreen.decreaseQuantity();
    });
    await AllureReporter.step(`Verify order quantity equals: 0`, async () => {
      await orderScreen.verifyQuantity(0);
    });
    {
      const actual = await orderScreen.getEstimatedTotal();
      const expected = "$0.00";
      await AllureReporter.step(
        `Validate estimated total: Expected ${expected}, Actual ${actual}`,
        async () => {
          expect(actual).toBe(expected);
        },
      );
    }
    await AllureReporter.step(
      `Verify Review enabled equals: false`,
      async () => {
        await orderScreen.verifyReviewEnabled(false);
      },
    );
    await AllureReporter.step(
      "Capture evidence: A08-zero-quantity",
      async () => {
        const screenshot = await driver.saveScreenshot(
          "evidence/android/A08-zero-quantity.png",
        );
        AllureReporter.attachScreenshot(
          "A08-zero-quantity",
          screenshot.toString("base64"),
        );
      },
    );
    console.log("Zero quantity, zero total and disabled Review validated");

    // Restore valid quantity so price validation is independent.
    await AllureReporter.step(`Increase order quantity`, async () => {
      await orderScreen.increaseQuantity();
    });
    await AllureReporter.step(`Verify order quantity equals: 1`, async () => {
      await orderScreen.verifyQuantity(1);
    });
    await AllureReporter.step(
      `Verify Review enabled equals: true`,
      async () => {
        await orderScreen.verifyReviewEnabled(true);
      },
    );

    // Scenario 2: Zero limit price

    await AllureReporter.step(`Enter limit price: 0`, async () => {
      await orderScreen.enterLimitPrice("0");
    });

    await AllureReporter.step(
      `Verify Review enabled equals: false`,
      async () => {
        await orderScreen.verifyReviewEnabled(false);
      },
    );

    await AllureReporter.step("Capture evidence: A08-zero-price", async () => {
      const screenshot = await driver.saveScreenshot(
        "evidence/android/A08-zero-price.png",
      );
      AllureReporter.attachScreenshot(
        "A08-zero-price",
        screenshot.toString("base64"),
      );
    });

    console.log("Zero price validation passed");

    // Restore a valid price before testing the next invalid input.
    const recoveryPrice = TradingCalculator.calculateBuyLimitPrice(
      await orderScreen.getReferencePrice(),
      10,
    );
    await AllureReporter.step(
      `Enter limit price: ${recoveryPrice}`,
      async () => {
        await orderScreen.enterLimitPrice(recoveryPrice);
      },
    );
    await AllureReporter.step(
      `Verify Review enabled equals: true`,
      async () => {
        await orderScreen.verifyReviewEnabled(true);
      },
    );

    // Scenario 3: Empty limit price

    await AllureReporter.step(`Clear limit price`, async () => {
      await orderScreen.clearLimitPrice();
    });

    await AllureReporter.step(
      `Verify Review enabled equals: false`,
      async () => {
        await orderScreen.verifyReviewEnabled(false);
      },
    );

    await AllureReporter.step("Capture evidence: A08-empty-price", async () => {
      const screenshot = await driver.saveScreenshot(
        "evidence/android/A08-empty-price.png",
      );
      AllureReporter.attachScreenshot(
        "A08-empty-price",
        screenshot.toString("base64"),
      );
    });

    console.log("Empty price validation passed");

    // Scenario 4: Restore valid price

    const referencePrice = await orderScreen.getReferencePrice();

    const validPrice = TradingCalculator.calculateBuyLimitPrice(
      referencePrice,
      10,
    );

    await AllureReporter.step(`Enter limit price: ${validPrice}`, async () => {
      await orderScreen.enterLimitPrice(validPrice);
    });

    await AllureReporter.step(
      `Verify Review enabled equals: true`,
      async () => {
        await orderScreen.verifyReviewEnabled(true);
      },
    );

    console.log("Valid price recovery validated");

    await AllureReporter.step(
      "Capture evidence: A08-valid-price-restored",
      async () => {
        const screenshot = await driver.saveScreenshot(
          "evidence/android/A08-valid-price-restored.png",
        );
        AllureReporter.attachScreenshot(
          "A08-valid-price-restored",
          screenshot.toString("base64"),
        );
      },
    );
  });
});
