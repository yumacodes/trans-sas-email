import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createConfig } from './server/config.js';
import { createMailHandler } from './server/handler.js';

export default defineConfig(({ mode }) => {
  function addMailApi(server) {
    const env = loadEnv(mode, process.cwd(), '');
    const handler = createMailHandler(createConfig(env, { development: true }));
    server.middlewares.use((request, response, next) => {
      if (request.url?.split('?')[0] === '/api/mail') void handler(request, response);
      else next();
    });
  }

  return {
    plugins: [react(), {
      name: 'local-mail-api',
      configureServer: addMailApi,
      configurePreviewServer: addMailApi,
    }],
  };
});
