
import "dotenv/config";

export interface HealthResult {
    status: "healthy" | "unhealthy";
    reason: string;
    checkedAt: string;
    value?: number;
    ageSeconds?: number;
}

export function evaluateProbe(
    samples: { value: [number, string] }[],
    now: number,
    maxAge: number
): HealthResult {

    const checkedAt = new Date(now * 1000).toISOString();

    const fail = (reason: string): HealthResult => ({
        status: "unhealthy",
        reason,
        checkedAt
    });

    if (samples.length !== 1) {
        return fail("Missing or ambiguous probe metric");
    }

    const [timestamp, rawValue] = samples[0].value;
    const value = Number(rawValue);
    const ageSeconds = now - timestamp;

    if (!Number.isFinite(ageSeconds) ||
        ageSeconds > maxAge ||
        ageSeconds < -5) {
        return fail("Stale or invalid probe timestamp");
    }

    if (value !== 1) {
        return fail("Backend probe unsuccessful");
    }

    return {
        status: "healthy",
        reason: "Backend probe successful",
        checkedAt,
        value,
        ageSeconds
    };
}

export async function checkHealth(): Promise<HealthResult> {

    const baseURL =
        process.env.PROMETHEUS_URL || "http://localhost:9090";

    const maxAge =
        Number(process.env.MONITORING_SCRAPE_INTERVAL_SECONDS || 15) * 3;

    try {
        const query = 'probe_success{job="navia-backend"}';

        const getMetric = async (expression: string) => {
            const url = new URL("/api/v1/query", baseURL);
            url.searchParams.set("query", expression);

            const response = await fetch(url, {
                signal: AbortSignal.timeout(10000)
            });

            if (!response.ok) {
                throw new Error(`Prometheus HTTP ${response.status}`);
            }

            const body = await response.json();

            if (body.status !== "success" ||
                body.data.resultType !== "vector") {
                throw new Error("Invalid Prometheus response");
            }

            return body.data.result;
        };

        const samples = await getMetric(query);

        // Retrieve the original scrape timestamp,
        // not the instant query evaluation timestamp.
        const timestamps = await getMetric(`timestamp(${query})`);

        if (samples.length === 1 && timestamps.length === 1) {
            samples[0].value[0] = Number(timestamps[0].value[1]);
        } else {
            return evaluateProbe([], Date.now() / 1000, maxAge);
        }

        return evaluateProbe(
            samples,
            Date.now() / 1000,
            maxAge
        );

    } catch (error) {
        return {
            status: "unhealthy",
            reason: String(error),
            checkedAt: new Date().toISOString()
        };
    }
}

if (require.main === module) {
    checkHealth().then(result => {
        console.log(JSON.stringify(result));
        process.exitCode = result.status === "healthy" ? 0 : 1;
    });
}
