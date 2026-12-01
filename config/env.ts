export const env = {
  baseURL: process.env.BASE_URL ?? 'https://automationexercise.com',
  // Low parallelism on purpose: this is a public third-party site behind Cloudflare.
  workers: Number(process.env.WORKERS ?? (process.env.CI ? 1 : 2)),
  retries: Number(process.env.RETRIES ?? (process.env.CI ? 1 : 0)),
  runId: process.env.GITHUB_RUN_ID ?? 'local',
} as const;
