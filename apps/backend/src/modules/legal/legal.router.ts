import { Router } from 'express';
import { LegalController, requireLegalAdmin } from './legal.controller';

export const legalRouter = Router();

legalRouter.get('/legal', LegalController.listDocuments);
legalRouter.get('/legal/:slug', LegalController.getDocument);

legalRouter.post('/admin/legal', requireLegalAdmin, LegalController.createDocument);
legalRouter.put('/admin/legal/:id', requireLegalAdmin, LegalController.updateDocument);
legalRouter.delete('/admin/legal/:id', requireLegalAdmin, LegalController.deleteDocument);

export default legalRouter;
