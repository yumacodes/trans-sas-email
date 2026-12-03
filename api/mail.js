import { createConfig } from '../server/config.js';
import { createMailHandler } from '../server/handler.js';

let handler;

export default function mail(request, response) {
  if (!handler) {
    try {
      handler = createMailHandler(createConfig());
    } catch {
      response.statusCode = 503;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', 'no-store');
      response.end(JSON.stringify({ error: 'Mail sessions are not configured on this server.' }));
      return;
    }
  }
  return handler(request, response);
}
