/**
 * API v1 route table.
 */
import { Router } from 'express';
import { authLimiter, aiLimiter, feedbackLimiter } from '../middleware/rateLimit.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { photoUpload, fileUpload } from '../middleware/upload.js';
import {
  forgotRules, loginRules, registerRules, resendRules, resetRules, verifyRules,
} from '../validators/auth.js';
import * as auth from '../controllers/authController.js';
import * as cvs from '../controllers/cvController.js';
import * as templates from '../controllers/templateController.js';
import * as ai from '../controllers/aiController.js';
import * as payments from '../controllers/paymentController.js';
import * as downloads from '../controllers/downloadController.js';
import * as users from '../controllers/userController.js';
import * as admin from '../controllers/adminController.js';
import * as pub from '../controllers/publicController.js';
import * as analytics from '../controllers/analyticsController.js';
import * as feedback from '../controllers/feedbackController.js';
import { issueCsrf } from '../middleware/csrf.js';

const router = Router();

router.get('/health', (req, res) => {
  res.json({ success: true, data: { ok: true, time: new Date().toISOString() } });
});

router.get('/auth/csrf', issueCsrf);
router.post('/auth/register', authLimiter, registerRules, validate, auth.register);
router.post('/auth/login', authLimiter, loginRules, validate, auth.login);
router.post('/auth/logout', auth.logout);
router.post('/auth/refresh', auth.refresh);
router.post('/auth/verify-email', authLimiter, verifyRules, validate, auth.verifyEmail);
router.post('/auth/resend-verification', authLimiter, resendRules, validate, auth.resendVerification);
router.post('/auth/forgot-password', authLimiter, forgotRules, validate, auth.forgotPassword);
router.post('/auth/reset-password', authLimiter, resetRules, validate, auth.resetPassword);
router.get('/auth/me', requireAuth, auth.me);

router.get('/templates', templates.listTemplates);

router.get('/cvs', requireAuth, cvs.listCvs);
router.post('/cvs', requireAuth, cvs.createCv);
router.post('/cvs/import', requireAuth, aiLimiter, fileUpload.single('file'), cvs.importUpload);
router.post('/cvs/import/text', requireAuth, aiLimiter, cvs.importText);
router.get('/cvs/:id', requireAuth, cvs.getCv);
router.patch('/cvs/:id', requireAuth, cvs.updateCv);
router.delete('/cvs/:id', requireAuth, cvs.deleteCv);
router.post('/cvs/:id/duplicate', requireAuth, cvs.duplicateCv);
router.get('/cvs/:id/versions', requireAuth, cvs.listVersions);
router.post('/cvs/:id/restore', requireAuth, cvs.restoreVersion);
router.post('/cvs/:id/share', requireAuth, cvs.setShare);
router.get('/cvs/:id/qr', requireAuth, cvs.qrCode);
router.post('/cvs/:id/photo', requireAuth, photoUpload.single('photo'), cvs.uploadPhoto);
router.delete('/cvs/:id/photo', requireAuth, cvs.deletePhoto);
router.get('/cvs/:id/photo', requireAuth, cvs.readPhoto);

router.post('/ai/summary', requireAuth, aiLimiter, ai.summary);
router.post('/ai/improve-bullet', requireAuth, aiLimiter, ai.improveBullet);
router.post('/ai/generate-bullets', requireAuth, aiLimiter, ai.generateBullets);
router.post('/ai/tailor', requireAuth, aiLimiter, ai.tailor);
router.post('/ai/ats-score', requireAuth, aiLimiter, ai.ats);
router.post('/ai/cover-letter', requireAuth, aiLimiter, ai.coverLetter);
router.post('/ai/cover-letter/save', requireAuth, ai.saveCoverLetter);
router.post('/ai/proofread', requireAuth, aiLimiter, ai.proofread);
router.get('/ai/usage', requireAuth, ai.usage);

router.get('/payments/pricing', payments.pricing);
router.post('/payments/validate-coupon', payments.validateCoupon);
router.post('/payments/checkout', requireAuth, payments.createCheckout);
router.post('/payments/verify', requireAuth, payments.verifyReturn);
router.post('/payments/webhook', payments.webhook);
router.get('/payments/history', requireAuth, payments.history);
router.post('/payments/:id/refund-request', requireAuth, payments.requestRefund);

router.post('/download/:cvId', requireAuth, downloads.createDownload);
router.get('/download/file/:token', downloads.fetchFile);

router.patch('/users/me', requireAuth, users.updateProfile);
router.post('/users/me/password', requireAuth, users.changePassword);
router.get('/users/me/export', requireAuth, users.exportData);
router.post('/users/me/delete', requireAuth, users.deleteAccount);

router.get('/public/:slug', pub.publicCv);
router.get('/public/:slug/photo', pub.publicPhoto);

router.post('/analytics', analytics.track);
router.post('/feedback', feedbackLimiter, feedback.submit);

router.get('/admin/stats', requireAuth, requireAdmin, admin.stats);
router.get('/admin/feedback', requireAuth, requireAdmin, feedback.list);
router.patch('/admin/feedback/:id', requireAuth, requireAdmin, feedback.updateStatus);
router.get('/admin/users', requireAuth, requireAdmin, admin.listUsers);
router.patch('/admin/users/:id', requireAuth, requireAdmin, admin.updateUser);
router.get('/admin/payments', requireAuth, requireAdmin, admin.listPayments);
router.post('/admin/payments/:id/refund', requireAuth, requireAdmin, admin.resolveRefund);
router.get('/admin/coupons', requireAuth, requireAdmin, admin.listCoupons);
router.post('/admin/coupons', requireAuth, requireAdmin, admin.upsertCoupon);
router.delete('/admin/coupons/:id', requireAuth, requireAdmin, admin.deleteCoupon);
router.get('/admin/pricing', requireAuth, requireAdmin, admin.getPricingAdmin);
router.put('/admin/pricing', requireAuth, requireAdmin, admin.updatePricing);
router.get('/admin/templates', requireAuth, requireAdmin, admin.listTemplatesAdmin);
router.patch('/admin/templates/:key', requireAuth, requireAdmin, admin.updateTemplate);
router.get('/admin/ai-usage', requireAuth, requireAdmin, admin.aiUsage);

export default router;
