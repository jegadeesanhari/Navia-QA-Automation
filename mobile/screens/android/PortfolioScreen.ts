import { BaseScreen } from "../BaseScreen";
import { $, $$, driver } from "@wdio/globals";
import { XMLParser } from "fast-xml-parser";

export class PortfolioScreen extends BaseScreen {
  private readonly root = "id=portfolio.root";

  private readonly totalValue = "id=portfolio.totalValue";

  private readonly pnl = "id=portfolio.pnl";

  private readonly list = "id=portfolio.list";

  private readonly empty = "id=portfolio.empty";

  // Dynamic locators

  private holding(symbol: string): string {
    return `id=portfolio.holding.${symbol}`;
  }

  private holdingValue(symbol: string): string {
    return `id=portfolio.holding.${symbol}.value`;
  }

  private holdingPnl(symbol: string): string {
    return `id=portfolio.holding.${symbol}.pnl`;
  }

  private holdingDetails(symbol: string): string {
    return (
      `//*[@resource-id="portfolio.holding.${symbol}"]` +
      `//android.widget.TextView[contains(@text," @ ")]`
    );
  }

  private collectNodes(value: unknown): XmlNode[] {
    if (Array.isArray(value)) {
      return value.flatMap((item) => this.collectNodes(item));
    }

    if (value === null || typeof value !== "object") {
      return [];
    }

    const node = value as XmlNode;

    return [
      node,
      ...Object.values(node).flatMap((item) => this.collectNodes(item)),
    ];
  }

  private getNodeText(nodes: XmlNode[], resourceId: string): string {
    const node = nodes.find((item) => item["resource-id"] === resourceId);

    if (!node?.text?.trim()) {
      throw new Error(`Missing text for resource ID: ${resourceId}`);
    }

    return node.text;
  }

  // Screen validation

  async verifyPortfolioScreen(): Promise<void> {
    await this.waitForVisible(this.root);

    console.log("Portfolio screen validated");
  }

  // Portfolio summary

  async getTotalValue(): Promise<string> {
    return await this.getText(this.totalValue);
  }

  async getPortfolioPnl(): Promise<string> {
    return await this.getText(this.pnl);
  }

  async isPortfolioEmpty(): Promise<boolean> {
    return await $(this.empty).isDisplayed();
  }

  // Individual holding validation

  async verifyHolding(symbol: string): Promise<void> {
    await this.waitForVisible(this.holding(symbol));

    console.log(`${symbol} holding validated`);
  }

  async hasHolding(symbol: string): Promise<boolean> {
    return await $(this.holding(symbol)).isExisting();
  }

  async getHoldingValue(symbol: string): Promise<string> {
    return await this.getText(this.holdingValue(symbol));
  }

  async getHoldingPnl(symbol: string): Promise<string> {
    return await this.getText(this.holdingPnl(symbol));
  }

  // Holding quantity and average purchase price

  async getHoldingDetails(symbol: string): Promise<string> {
    return await this.getText(this.holdingDetails(symbol));
  }

  async getHoldingQuantity(symbol: string): Promise<number> {
    const details = await this.getHoldingDetails(symbol);

    const quantity = Number(details.split("@")[0].trim());

    if (!Number.isFinite(quantity) || quantity <= 0) {
      throw new Error(`Invalid holding quantity for ${symbol}: ${details}`);
    }

    return quantity;
  }

  async getHoldingAverageCost(symbol: string): Promise<string> {
    const details = await this.getHoldingDetails(symbol);

    const averageCost = details.split("@")[1]?.trim();

    if (!averageCost) {
      throw new Error(`Invalid average cost for ${symbol}: ${details}`);
    }

    return averageCost;
  }

  // Retrieve all available holdings dynamically

  async getAllHoldingSymbols(): Promise<string[]> {
    await this.waitForVisible(this.list);

    const elements = await $$(
      '//*[starts-with(@resource-id,"portfolio.holding.") ' +
        'and not(contains(@resource-id,".value")) ' +
        'and not(contains(@resource-id,".pnl"))]',
    );

    const symbols: string[] = [];

    for (const element of elements) {
      const resourceId = await element.getAttribute("resource-id");

      if (!resourceId) {
        continue;
      }

      const symbol = resourceId.replace("portfolio.holding.", "");

      symbols.push(symbol);
    }

    return [...new Set(symbols)];
  }

  async getPortfolioSnapshot(): Promise<PortfolioSnapshot> {
    await this.waitForVisible(this.root);

    await this.waitForVisible(this.list);

    // Capture the entire UI hierarchy once

    const source = await driver.getPageSource();

    // Convert XML into a JavaScript object

    const parser = new XMLParser({
      ignoreAttributes: false,

      attributeNamePrefix: "",

      parseAttributeValue: false,
    });

    const parsed: unknown = parser.parse(source);

    const nodes = this.collectNodes(parsed);

    const portfolioRoot = nodes.find(
      (node) => node["resource-id"] === "portfolio.root",
    );

    if (!portfolioRoot) {
      throw new Error("Portfolio root missing from XML snapshot");
    }

    const portfolioNodes = this.collectNodes(portfolioRoot);

    const holdingNodes = portfolioNodes.filter((node) => {
      const id = node["resource-id"];

      return (
        typeof id === "string" &&
        id.startsWith("portfolio.holding.") &&
        !id.endsWith(".value") &&
        !id.endsWith(".pnl")
      );
    });

    const holdings: HoldingSnapshot[] = [];

    for (const holdingNode of holdingNodes) {
      const resourceId = holdingNode["resource-id"];

      if (!resourceId) {
        throw new Error("Holding resource ID missing");
      }

      const symbol = resourceId.replace("portfolio.holding.", "");

      const childNodes = this.collectNodes(holdingNode);

      const details = childNodes.find((node) =>
        node.text?.includes(" @ "),
      )?.text;

      if (!details) {
        throw new Error(`Holding details missing for ${symbol}`);
      }

      const [quantityText, costText] = details.split("@");

      const quantity = Number(quantityText.trim());

      const averageCost = costText?.trim();

      if (!Number.isFinite(quantity) || quantity <= 0 || !averageCost) {
        throw new Error(`Invalid holding details: ${details}`);
      }

      const marketValue = this.getNodeText(childNodes, `${resourceId}.value`);

      const pnl = this.getNodeText(childNodes, `${resourceId}.pnl`);

      holdings.push({
        symbol,

        quantity,

        averageCost,

        marketValue,

        pnl,
      });
    }

    if (holdings.length === 0) {
      throw new Error("No holdings found in Portfolio snapshot");
    }

    return {
      holdings,

      totalValue: this.getNodeText(portfolioNodes, "portfolio.totalValue"),

      totalPnl: this.getNodeText(portfolioNodes, "portfolio.pnl"),

      source,
    };
  }
}

export interface HoldingSnapshot {
  symbol: string;

  quantity: number;

  averageCost: string;

  marketValue: string;

  pnl: string;
}

export interface PortfolioSnapshot {
  holdings: HoldingSnapshot[];

  totalValue: string;

  totalPnl: string;

  source: string;
}

interface XmlNode {
  "resource-id"?: string;

  text?: string;

  [key: string]: unknown;
}
