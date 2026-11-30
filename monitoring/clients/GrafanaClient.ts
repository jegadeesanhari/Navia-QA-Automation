import type { APIRequestContext } from '@playwright/test';
export class GrafanaClient {
  readonly url = process.env.GRAFANA_URL || 'http://localhost:3000';
  readonly uid = process.env.GRAFANA_DATASOURCE_UID || 'navia-prometheus';
  private readonly token = process.env.GRAFANA_TOKEN;
  constructor(private readonly request: APIRequestContext) {
    if (!this.token) throw new Error('GRAFANA_TOKEN is required');
  }
  private async get(path: string, params?: Record<string,string>) {
    const response = await this.request.get(this.url + path, { headers: { Authorization: `Bearer ${this.token}` }, params });
    if (!response.ok()) throw new Error(`Grafana ${path}: HTTP ${response.status()}`);
    return response.json();
  }
  health() { return this.get('/api/health'); }
  dashboard() { return this.get('/api/dashboards/uid/' + (process.env.GRAFANA_DASHBOARD_UID || 'navia-server-monitoring')); }
  datasourceHealth() { return this.get(`/api/datasources/uid/${this.uid}/health`); }
  query(expr: string, time: number) { return this.get(`/api/datasources/proxy/uid/${this.uid}/api/v1/query`, {query:expr,time:String(time)}); }
  range(expr: string, end: number) { return this.get(`/api/datasources/proxy/uid/${this.uid}/api/v1/query_range`, {query:expr,start:String(end-21600),end:String(end),step:'60'}); }
}
