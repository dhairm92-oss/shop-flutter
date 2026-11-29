import { Router } from 'express';
import { AuthController, createPasswordResetController } from './auth.controller';
import { PasswordResetService } from './passwordReset.service';
import { authenticateUser } from '../../core/auth.middleware';

/** The reset service (and its mail sender) is injected by the app so this module never depends on the mail module. */
export function createAuthRouter(resetService: PasswordResetService): Router {
  const router = Router();
  const reset = createPasswordResetController(resetService);

  router.post('/register', AuthController.register);
  router.post('/login', AuthController.login);
  router.post('/forgot-password', reset.forgotPassword);
  router.post('/verify-reset-code', reset.verifyResetCode);
  router.post('/reset-password', reset.resetPassword);
  router.post('/resend-code', reset.resendCode);
  router.post('/social-login', AuthController.socialLogin);
  router.post('/google', AuthController.googleLogin);
  router.post('/facebook', AuthController.facebookLogin);
  router.get('/me', authenticateUser, AuthController.getMe);

  return router;
}
