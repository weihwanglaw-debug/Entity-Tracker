import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  use: { channel: 'msedge', baseURL: 'https://localhost:7144', ignoreHTTPSErrors: true },
  webServer: {
    command: 'dotnet run --no-build --project ../api --urls https://localhost:7144',
    url: 'https://localhost:7144/api/v1/app-config',
    ignoreHTTPSErrors: true,
    reuseExistingServer: false,
  },
})
