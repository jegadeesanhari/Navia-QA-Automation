import type { APIRequestContext } from "@playwright/test";

export interface NotificationAlert {
    status: "firing" | "resolved";
    labels: Record<string, string>;
    annotations: Record<string, string>;
    startsAt: string;
    endsAt: string;
    fingerprint: string;
}

export interface Notification {
    received_at: string;
    payload: {
        receiver: string;
        status: "firing" | "resolved";
        alerts: NotificationAlert[];
    };
}

interface NotificationResponse {
    count: number;
    notifications: Notification[];
}

export class NotificationClient {

    private readonly baseURL: string;

    constructor(
        private readonly request: APIRequestContext
    ) {
        this.baseURL =
            process.env.NOTIFICATION_URL ||
            "http://localhost:8001";
    }

    async getNotifications(): Promise<Notification[]> {

        const response = await this.request.get(
            `${this.baseURL}/notifications`
        );

        if (!response.ok()) {
            throw new Error(
                `Notification API error: ${response.status()}`
            );
        }

        const body: NotificationResponse =
            await response.json();

        return body.notifications;
    }

    async getMatchingNotifications(
        alertName: string,
        status: "firing" | "resolved",
        since: string
    ): Promise<Notification[]> {

        const notifications =
            await this.getNotifications();

        return notifications.filter(notification =>

            Date.parse(notification.received_at) >=
                Date.parse(since) &&

            notification.payload.alerts.some(alert =>
                alert.labels.alertname === alertName &&
                alert.status === status
            )
        );
    }

    async hasNotification(
        alertName: string,
        status: "firing" | "resolved",
        since: string
    ): Promise<boolean> {

        const notifications =
            await this.getMatchingNotifications(
                alertName,
                status,
                since
            );

        return notifications.length > 0;
    }
}