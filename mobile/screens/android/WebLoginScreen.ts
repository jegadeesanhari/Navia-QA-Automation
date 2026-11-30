import { driver } from "@wdio/globals";
import { BaseScreen } from "../BaseScreen";

export class WebLoginScreen extends BaseScreen {
  private readonly usernameField = "#web-username";

  private readonly passwordField = "#web-password";

  private readonly loginButton = "#web-submit";

  private readonly webViewContext =
    "WEBVIEW_com.vadimtoptunov.chaosbank_android";

  async switchToWebView(): Promise<void> {
    await driver.waitUntil(
      async () => {
        const contexts = await driver.getContexts();

        return contexts.some(
          (context) => String(context) === this.webViewContext,
        );
      },
      {
        timeout: 30000,
        interval: 1000,
        timeoutMsg: "ChaosBank WebView not available",
      },
    );

    await driver.switchContext(this.webViewContext);
  }

  async verifyWebLoginScreen(): Promise<void> {
    await this.waitForVisible(this.usernameField);

    await this.verifyVisible(this.passwordField);

    await this.verifyVisible(this.loginButton);
  }

  async enterUsername(username: string): Promise<void> {
    await this.clearAndFill(this.usernameField, username);
  }

  async enterPassword(password: string): Promise<void> {
    await this.clearAndFill(this.passwordField, password);
  }

  async clickWebLogin(): Promise<void> {
    await this.click(this.loginButton);
  }

  async switchToNative(): Promise<void> {
    await driver.switchContext("NATIVE_APP");
  }

  async login(username: string, password: string): Promise<void> {
    await this.enterUsername(username);

    await this.enterPassword(password);

    await this.clickWebLogin();
  }
}
