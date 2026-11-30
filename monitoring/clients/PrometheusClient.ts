import type { APIRequestContext } from "@playwright/test";

export interface PrometheusSample {
  metric: Record<string, string>;
  value: [number, string];
}

interface PrometheusQueryResponse {
  status: string;
  data: {
    resultType: string;
    result: PrometheusSample[];
  };
}

export interface PrometheusAlert {
  labels: Record<string, string>;
  annotations: Record<string, string>;
  state: "pending" | "firing";
  activeAt: string;
  value: string;
}

export interface PrometheusAlertRule {
  name: string;
  query: string;
  duration: number;
  state: "inactive" | "pending" | "firing";
  health: string;
  labels: Record<string, string>;
  alerts: PrometheusAlert[];
  type: string;
}

export interface PrometheusRuleGroup {
  name: string;
  interval: number;
  rules: PrometheusAlertRule[];
}

export class PrometheusClient {
  private readonly baseURL: string;

  constructor(private readonly request: APIRequestContext) {
    this.baseURL = process.env.PROMETHEUS_URL || "http://localhost:9090";
  }

  async query(expression: string): Promise<PrometheusSample[]> {
    const response = await this.request.get(`${this.baseURL}/api/v1/query`, {
      params: {
        query: expression,
      },
    });

    if (!response.ok()) {
      throw new Error(`Prometheus HTTP error: ${response.status()}`);
    }

    const body: PrometheusQueryResponse = await response.json();

    if (body.status !== "success") {
      throw new Error(`Prometheus query failed: ${expression}`);
    }

    if (body.data.resultType !== "vector") {
      throw new Error(`Unexpected result type: ${body.data.resultType}`);
    }

    return body.data.result;
  }

  async querySingleValue(expression: string): Promise<number> {
    const results = await this.query(expression);

    if (results.length !== 1) {
      throw new Error(
        `Expected one result for "${expression}", ` +
          `received ${results.length}`,
      );
    }

    const value = Number(results[0].value[1]);

    if (!Number.isFinite(value)) {
      throw new Error(`Invalid metric value: ${results[0].value[1]}`);
    }

    return value;
  }

  async getAlerts(): Promise<PrometheusAlert[]> {

    const response = await this.request.get(
        `${this.baseURL}/api/v1/alerts`
    );

    if (!response.ok()) {
        throw new Error(
            `Prometheus alerts HTTP error: ${response.status()}`
        );
    }

    const body = await response.json();

    if (body.status !== "success") {
        throw new Error(
            "Failed to retrieve Prometheus alerts"
        );
    }

    return body.data.alerts;
}

  async getRuleGroups(): Promise<PrometheusRuleGroup[]> {
    const response = await this.request.get(`${this.baseURL}/api/v1/rules`, {
      params: {
        type: "alert",
      },
    });

    if (!response.ok()) {
      throw new Error(`Unable to retrieve rules: ${response.status()}`);
    }

    const body = await response.json();

    if (body.status !== "success") {
      throw new Error("Prometheus rules API failed");
    }

    return body.data.groups;
  }

  async getAlertRules(groupName: string): Promise<PrometheusAlertRule[]> {
    const groups = await this.getRuleGroups();

    const group = groups.find((item) => item.name === groupName);

    if (!group) {
      throw new Error(`Rule group not found: ${groupName}`);
    }

    return group.rules;
  }

  async getActiveAlerts(): Promise<PrometheusAlert[]> {
    return this.getAlerts();
  }

  async getAlertState(
    alertName: string,
  ): Promise<"inactive" | "pending" | "firing"> {
    const alerts = await this.getActiveAlerts();

    const matchingAlerts = alerts.filter(
      (item) => item.labels.alertname === alertName,
    );

    if (matchingAlerts.some((item) => item.state === "firing")) {
      return "firing";
    }

    if (matchingAlerts.some((item) => item.state === "pending")) {
      return "pending";
    }

    return "inactive";
  }
}
