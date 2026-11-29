/**
 * Grava .env.production.local no Secrets Manager e devolve só o ARN e os nomes.
 * Não imprime valor.
 *
 * Uso: node scripts/push-web-secret.mjs
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const profile = process.env.AWS_PROFILE_NAME || "renthus";
const region = process.env.AWS_REGION_NAME || "sa-east-1";
const secretName = process.env.WEB_SECRET_NAME || "renthus-web/production";
const envPath = process.env.WEB_ENV_FILE || ".env.production.local";
const vercelEnvPath = process.env.WEB_VERCEL_ENV_JSON || "";

function parseEnv(text) {
    const out = {};
    for (const line of text.split(/\n/u)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq < 1) continue;
        const key = trimmed.slice(0, eq).trim();
        let value = trimmed.slice(eq + 1).trim();
        if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
        ) {
            value = value.slice(1, -1);
        }
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(key)) continue;
        out[key] = value;
    }
    return out;
}

function aws(args, input) {
    const result = spawnSync("aws", ["--profile", profile, "--region", region, ...args], {
        input,
        encoding: "utf8",
        shell: process.platform === "win32",
    });
    if (result.status !== 0) {
        const detail = (result.stderr || result.stdout || "").slice(0, 400);
        throw new Error(`aws ${args[0]} ${args[1] || ""} falhou: ${detail}`);
    }
    return result.stdout;
}

function sane(key, value) {
    if (typeof value !== "string" || value.trim().length === 0) return false;
    if (value.includes("{") || value.includes("truncated")) return false;
    if (key.endsWith("_QUEUE_URL")) return value.startsWith("https://sqs.");
    if (key === "SQS_DISPATCH_ENABLED") return value === "0" || value === "1";
    if (key === "AWS_ACCESS_KEY_ID") return /^A(KIA|SIA)[0-9A-Z]{16}$/u.test(value);
    if (key === "AWS_SECRET_ACCESS_KEY") return value.length >= 20 && value.length <= 128;
    if (key.startsWith("PAGARME_WEBHOOK_BASIC_")) return value.length < 500;
    if (key === "PLATFORM_ADMIN_IP_ALLOWLIST") return value.length < 500;
    return value.length <= 8000;
}

function fillMissing(target, source) {
    for (const [key, value] of Object.entries(source)) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/u.test(key)) continue;
        if (target[key]?.trim()) continue;
        if (!sane(key, value)) continue;
        target[key] = value;
    }
}

const parsed = parseEnv(readFileSync(envPath, "utf8"));
const lambdaName = process.env.WEB_LAMBDA_FUNCTION || "renthus-inbound-worker";
try {
    const lambdaRaw = aws([
        "lambda",
        "get-function-configuration",
        "--function-name",
        lambdaName,
        "--query",
        "Environment.Variables",
        "--output",
        "json",
    ]);
    fillMissing(parsed, JSON.parse(lambdaRaw));
} catch {
    // A Lambda nao tem todas as chaves do site. O que faltar continua na checagem abaixo.
}
const vercelRows = [];
if (vercelEnvPath) {
    const dumped = JSON.parse(readFileSync(vercelEnvPath, "utf8"));
    const walk = (node) => {
        if (!node || typeof node !== "object") return;
        if (typeof node.key === "string" && typeof node.id === "string") vercelRows.push(node);
        if (Array.isArray(node)) node.forEach(walk);
        else Object.values(node).forEach(walk);
    };
    walk(dumped);
    const fromVercel = {};
    for (const row of vercelRows) {
        const target = Array.isArray(row.target) ? row.target.join(",") : String(row.target || "");
        if (!target.includes("production")) continue;
        if (typeof row.value !== "string") continue;
        fromVercel[row.key] = row.value;
    }
    fillMissing(parsed, fromVercel);
}
const extraFiles = (process.env.WEB_ENV_EXTRA_FILES || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
for (const file of extraFiles) {
    const dumped = JSON.parse(readFileSync(file, "utf8"));
    const row = dumped && typeof dumped.key === "string" ? dumped : dumped?.result;
    if (!row || typeof row.key !== "string" || typeof row.value !== "string") continue;
    fillMissing(parsed, { [row.key]: row.value });
}
const pagarmePath = process.env.WEB_PAGARME_ENV_FILE || ".env.pagarme.local";
if (existsSync(pagarmePath)) {
    const pagarme = parseEnv(readFileSync(pagarmePath, "utf8"));
    const fileUser = pagarme.PAGARME_WEBHOOK_BASIC_USER?.trim() || "";
    const filePass = pagarme.PAGARME_WEBHOOK_BASIC_PASSWORD?.trim() || "";
    const chosenUser = parsed.PAGARME_WEBHOOK_BASIC_USER?.trim() || "";
    if (fileUser && filePass && sane("PAGARME_WEBHOOK_BASIC_PASSWORD", filePass)) {
        if (chosenUser && chosenUser !== fileUser) {
            throw new Error("PAGARME_WEBHOOK_BASIC_USER local nao confere com o da producao");
        }
        if (!chosenUser) parsed.PAGARME_WEBHOOK_BASIC_USER = fileUser;
        parsed.PAGARME_WEBHOOK_BASIC_PASSWORD = filePass;
    }
}
delete parsed.AWS_ACCESS_KEY_ID;
delete parsed.AWS_SECRET_ACCESS_KEY;
delete parsed.AWS_SESSION_TOKEN;
const keys = Object.keys(parsed);
if (keys.length === 0) throw new Error("arquivo de ambiente sem chaves");

const required = [
    "CRON_SECRET",
    "SUPABASE_SERVICE_ROLE_KEY",
    "WHATSAPP_APP_SECRET",
    "PAGARME_API_KEY",
    "PAGARME_WEBHOOK_BASIC_USER",
    "PAGARME_WEBHOOK_BASIC_PASSWORD",
    "PLATFORM_ADMIN_IP_ALLOWLIST",
    "SQS_DISPATCH_ENABLED",
    "AWS_REGION",
    "SQS_INBOUND_QUEUE_URL",
    "SQS_OUTBOUND_QUEUE_URL",
];
const missing = required.filter((key) => !parsed[key]?.trim());
if (missing.length > 0) {
    const ids = {};
    for (const key of missing) {
        const row = vercelRows.find((item) => item.key === key);
        if (row?.id) ids[key] = row.id;
    }
    const idsPath = join(tmpdir(), "renthus-web-missing-env-ids.json");
    writeFileSync(idsPath, JSON.stringify(ids), { encoding: "utf8" });
    throw new Error(`chaves ausentes: ${missing.join(", ")} ids:${idsPath}`);
}

const bodyPath = join(tmpdir(), "renthus-web-secret.json");
writeFileSync(bodyPath, JSON.stringify(parsed), { encoding: "utf8" });
let arn = "";
try {
    const described = spawnSync(
        "aws",
        ["--profile", profile, "--region", region, "secretsmanager", "describe-secret", "--secret-id", secretName, "--output", "json"],
        { encoding: "utf8", shell: process.platform === "win32" }
    );
    if (described.status === 0) {
        aws(["secretsmanager", "put-secret-value", "--secret-id", secretName, "--secret-string", `file://${bodyPath.replace(/\\/g, "/")}`]);
        arn = JSON.parse(described.stdout).ARN;
    } else {
        const created = aws([
            "secretsmanager",
            "create-secret",
            "--name",
            secretName,
            "--secret-string",
            `file://${bodyPath.replace(/\\/g, "/")}`,
            "--output",
            "json",
        ]);
        arn = JSON.parse(created).ARN;
    }
} finally {
    unlinkSync(bodyPath);
}

const namesPath = join(tmpdir(), "renthus-web-secret-keys.json");
writeFileSync(namesPath, JSON.stringify({ arn, keys }), { encoding: "utf8" });
const dotenvPath = join(tmpdir(), "renthus-web-merged.env");
const dotenv = keys
    .map((key) => {
        const value = String(parsed[key] ?? "");
        const quoted = `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\r?\n/g, "\\n")}"`;
        return `${key}=${quoted}`;
    })
    .join("\n");
writeFileSync(dotenvPath, `${dotenv}\n`, { encoding: "utf8" });
process.stdout.write(`${namesPath}\n${keys.length}\n${dotenvPath}\n`);
