import { Request, Response, Router } from 'express';
import { WebSearchService } from './websearch.service';

/** GET /api/web-search?q=shoes&lang=ar: products from shops on the internet. */
export function createWebSearchRouter(service: WebSearchService = new WebSearchService()): Router {
  const router = Router();
  router.get('/web-search', async (req: Request, res: Response) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const lang = typeof req.query.lang === 'string' ? req.query.lang : 'en';
    if (q.trim().length < 2) {
      res.status(200).json({ data: { provider: 'none', demo: false, results: [] } });
      return;
    }
    try {
      res.status(200).json({ data: await service.search(q, lang) });
    } catch (error) {
      res.status(502).json({ error: 'The web search is not available right now', message: (error as Error).message });
    }
  });
  return router;
}
