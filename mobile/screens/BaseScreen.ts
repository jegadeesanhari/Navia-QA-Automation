
import { $, expect } from "@wdio/globals";

export class BaseScreen {

    async waitForVisible(
        locator: string,
        timeout = 15000
    ): Promise<void> {

        const element = await $(locator);

        await element.waitForDisplayed({
            timeout
        });
    }

    async click(locator: string): Promise<void> {

        const element = await $(locator);

        await element.waitForDisplayed();

        await element.click();
    }

    async clearAndFill(
        locator: string,
        value: string
    ): Promise<void> {

        const element = await $(locator);

        await element.waitForDisplayed();

        await element.setValue(value);
    }

    async getText(locator: string): Promise<string> {

        const element = await $(locator);

        await element.waitForDisplayed();

        return await element.getText();
    }

    async verifyVisible(locator: string): Promise<void> {

        const element = await $(locator);

        await expect(element).toBeDisplayed();
    }

    async verifyText(
        locator: string,
        expectedText: string
    ): Promise<void> {

        const element = await $(locator);

        await expect(element).toHaveText(expectedText);
    }
}
