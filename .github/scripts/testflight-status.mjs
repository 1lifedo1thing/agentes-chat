// Read only the app and this upload. Nothing here assigns testers, starts a review or publishes a build.
import { sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";

const { ASC_API_KEY_ID: kid, ASC_API_ISSUER_ID: iss, IOS_BUILD_NUMBER: number, RUNNER_TEMP } = process.env;
const key = readFileSync(`${RUNNER_TEMP}/AuthKey.p8`);
const encode = (data) => Buffer.from(JSON.stringify(data)).toString("base64url");

async function read(path) {
  // Short-lived and scoped to the single read being made.
  const iat = Math.floor(Date.now() / 1000);
  const header = encode({ alg: "ES256", kid, typ: "JWT" });
  const payload = encode({ iss, iat, exp: iat + 120, aud: "appstoreconnect-v1", scope: [`GET ${path}`] });
  const input = `${header}.${payload}`;
  const signature = sign("sha256", Buffer.from(input), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  const response = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    headers: { Authorization: `Bearer ${input}.${signature}` },
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`App Store Connect status unavailable (HTTP ${response.status})`);
  return response.json();
}

async function report() {
  const { data } = await read("/v1/apps?filter[bundleId]=chat.agentes.app");
  if (data.length !== 1) throw new Error("Could not identify the iOS app");
  const path = `/v1/builds?filter[app]=${data[0].id}&filter[version]=${number}&include=buildBetaDetail`;
  const end = Date.now() + 10 * 60 * 1000;
  let last;
  while (Date.now() < end) {
    const { data: builds, included } = await read(path);
    const build = builds[0]?.attributes;
    const internal = included?.find((item) => item.type === "buildBetaDetails")?.attributes.internalBuildState;
    const state = [build?.buildAudienceType, build?.processingState, internal].filter(Boolean).join(" / ") || "Waiting";
    if (state !== last) console.log(`Build ${number}: ${state}`);
    last = state;
    if (build?.buildAudienceType && build.buildAudienceType !== "INTERNAL_ONLY") {
      throw new Error("Apple did not confirm the internal audience");
    }
    if (internal === "IN_BETA_TESTING" && build?.processingState === "VALID") return;
    if (
      ["INVALID", "FAILED"].includes(build?.processingState) ||
      (internal && !["PROCESSING", "READY_FOR_BETA_TESTING"].includes(internal))
    ) {
      throw new Error(`Build ${number}: ${state}`);
    }
    await wait(30000);
  }
  console.warn(`::warning::Upload complete. Internal testing not yet confirmed for build ${number} (${last}).`);
}

await report();
