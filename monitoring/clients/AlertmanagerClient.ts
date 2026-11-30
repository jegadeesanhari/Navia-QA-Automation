import type { APIRequestContext } from "@playwright/test";

export interface AlertmanagerAlert {
    labels: Record<string, string>;
    annotations: Record<string, string>;
    startsAt: string;
    endsAt: string;
    status: {
        state: string;
        silencedBy: string[];
        inhibitedBy: string[];
    };
}

export class AlertmanagerClient {

    private readonly baseURL: string;

    constructor(
        private readonly request: APIRequestContext
    ) {

        this.baseURL =
            process.env.ALERTMANAGER_URL ||
            "http://localhost:9093";
    }

    async getAlerts(): Promise<AlertmanagerAlert[]> {

        const response = await this.request.get(
            `${this.baseURL}/api/v2/alerts`
        );

        if (!response.ok()) {
            throw new Error(
                `Alertmanager HTTP error: ${response.status()}`
            );
        }

        return await response.json();
    }

    async getAlertByName(
        alertName: string
    ): Promise<AlertmanagerAlert | undefined> {

        const alerts = await this.getAlerts();

        return alerts.find(
            alert => alert.labels.alertname === alertName
        );
    }

    async isAlertActive(
        alertName: string
    ): Promise<boolean> {

        const alerts = await this.getAlerts();

        return alerts.some(
            alert =>
                alert.labels.alertname === alertName &&
                alert.status.state === "active" &&
                alert.status.silencedBy.length === 0 &&
                alert.status.inhibitedBy.length === 0
        );
    }
}