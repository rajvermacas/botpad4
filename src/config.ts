const config = {
  MicrosoftAppId: process.env.CLIENT_ID,
  MicrosoftAppType: process.env.BOT_TYPE,
  MicrosoftAppTenantId: process.env.TENANT_ID,
  MicrosoftAppPassword: process.env.CLIENT_SECRET,
  openAIKey: process.env.OPENAI_API_KEY,
  openAIModelName: "gpt-4.1",
  // Polling configuration
  polling: {
    apiUrl: process.env.POLLING_API_URL || 'https://fakerestapi.azurewebsites.net/api/v1/Activities',
    intervalMs: parseInt(process.env.POLLING_INTERVAL_MS || '10000'),
    enabled: process.env.POLLING_ENABLED !== 'false'
  }
};

export default config;
