import { handleFeedback } from './feedback.js';

// Only /api/* reaches this Worker (assets.run_worker_first); everything else is served as static assets.
export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (pathname === '/api/feedback') return handleFeedback(req, env);
    return new Response('Not found', { status: 404 });
  },
};
