/**
 * OpenAPI 3 description of /api/v1. Served at /api/docs.
 * Schemas are illustrative; the controllers are the source of behavior.
 */
export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'CVForge API',
    version: '1.0.0',
    description: 'REST API for accounts, CVs, AI writing, Paystack/Stripe checkout, and downloads. Authenticate with the httpOnly session cookie from POST /auth/login. Send the csrf cookie value as X-CSRF-Token on every state-changing request.',
  },
  servers: [{ url: '/api/v1' }],
  tags: [
    { name: 'Auth' }, { name: 'CVs' }, { name: 'AI' }, { name: 'Payments' }, { name: 'Download' }, { name: 'Feedback' }, { name: 'Admin' },
  ],
  components: {
    securitySchemes: {
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'accessToken' },
    },
  },
  paths: {
    '/health': { get: { summary: 'Liveness', responses: { 200: { description: 'OK' } } } },
    '/auth/csrf': { get: { tags: ['Auth'], summary: 'Issue CSRF cookie', responses: { 200: { description: 'Token' } } } },
    '/auth/register': { post: { tags: ['Auth'], summary: 'Register and email a verification link', responses: { 201: { description: 'Created' } } } },
    '/auth/login': { post: { tags: ['Auth'], summary: 'Sign in (sets access and refresh cookies)', responses: { 200: { description: 'User' } } } },
    '/auth/logout': { post: { tags: ['Auth'], summary: 'Revoke refresh token', responses: { 200: { description: 'Signed out' } } } },
    '/auth/refresh': { post: { tags: ['Auth'], summary: 'Rotate refresh token', responses: { 200: { description: 'New session' } } } },
    '/auth/verify-email': { post: { tags: ['Auth'], summary: 'Confirm email', responses: { 200: { description: 'Verified' } } } },
    '/auth/forgot-password': { post: { tags: ['Auth'], summary: 'Send reset link', responses: { 200: { description: 'Always 200' } } } },
    '/auth/reset-password': { post: { tags: ['Auth'], summary: 'Set a new password', responses: { 200: { description: 'Updated' } } } },
    '/auth/me': { get: { tags: ['Auth'], security: [{ cookieAuth: [] }], summary: 'Current user', responses: { 200: { description: 'User' } } } },
    '/cvs': {
      get: { tags: ['CVs'], security: [{ cookieAuth: [] }], summary: 'List my CVs', responses: { 200: { description: 'Page' } } },
      post: { tags: ['CVs'], security: [{ cookieAuth: [] }], summary: 'Create a CV (sample content by default)', responses: { 201: { description: 'Created' } } },
    },
    '/cvs/{id}': {
      get: { tags: ['CVs'], security: [{ cookieAuth: [] }], summary: 'Get a CV', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'CV' } } },
      patch: { tags: ['CVs'], security: [{ cookieAuth: [] }], summary: 'Autosave content, theme, template', responses: { 200: { description: 'Saved' } } },
      delete: { tags: ['CVs'], security: [{ cookieAuth: [] }], summary: 'Delete a CV', responses: { 200: { description: 'Deleted' } } },
    },
    '/cvs/{id}/duplicate': { post: { tags: ['CVs'], security: [{ cookieAuth: [] }], summary: 'Duplicate', responses: { 201: { description: 'Copy' } } } },
    '/cvs/{id}/versions': { get: { tags: ['CVs'], security: [{ cookieAuth: [] }], summary: 'Version history', responses: { 200: { description: 'Versions' } } } },
    '/cvs/{id}/restore': { post: { tags: ['CVs'], security: [{ cookieAuth: [] }], summary: 'Restore a version', responses: { 200: { description: 'Restored' } } } },
    '/cvs/import': { post: { tags: ['CVs'], security: [{ cookieAuth: [] }], summary: 'Parse an uploaded PDF or DOCX', responses: { 200: { description: 'Content JSON' } } } },
    '/ai/summary': { post: { tags: ['AI'], security: [{ cookieAuth: [] }], summary: 'Generate a summary. Add ?stream=1 for SSE.', responses: { 200: { description: 'Text' } } } },
    '/ai/improve-bullet': { post: { tags: ['AI'], security: [{ cookieAuth: [] }], summary: 'Rewrite one bullet', responses: { 200: { description: 'Text' } } } },
    '/ai/generate-bullets': { post: { tags: ['AI'], security: [{ cookieAuth: [] }], summary: 'Bullets from a description', responses: { 200: { description: 'Text' } } } },
    '/ai/tailor': { post: { tags: ['AI'], security: [{ cookieAuth: [] }], summary: 'Tailor to a job description', responses: { 200: { description: 'JSON' } } } },
    '/ai/ats-score': { post: { tags: ['AI'], security: [{ cookieAuth: [] }], summary: 'ATS score and suggestions', responses: { 200: { description: 'Score' } } } },
    '/ai/cover-letter': { post: { tags: ['AI'], security: [{ cookieAuth: [] }], summary: 'Cover letter (Pro)', responses: { 200: { description: 'Letter' }, 402: { description: 'Upgrade' } } } },
    '/payments/pricing': { get: { tags: ['Payments'], summary: 'Public price list', responses: { 200: { description: 'Plans' } } } },
    '/payments/checkout': { post: { tags: ['Payments'], security: [{ cookieAuth: [] }], summary: 'Start Paystack or Stripe checkout', responses: { 200: { description: 'authorizationUrl' } } } },
    '/payments/webhook': { post: { tags: ['Payments'], summary: 'Signed provider webhook', responses: { 200: { description: 'Received' } } } },
    '/feedback': { post: { tags: ['Feedback'], summary: 'Submit private customer feedback', responses: { 201: { description: 'Feedback received' }, 422: { description: 'Invalid feedback' } } } },
    '/payments/verify': { post: { tags: ['Payments'], security: [{ cookieAuth: [] }], summary: 'Confirm a returned payment', responses: { 200: { description: 'Unlocked' } } } },
    '/download/{cvId}': { post: { tags: ['Download'], security: [{ cookieAuth: [] }], summary: 'Mint a 10-minute download URL after an entitlement check', responses: { 200: { description: 'URL' }, 402: { description: 'Payment required' } } } },
    '/admin/stats': { get: { tags: ['Admin'], security: [{ cookieAuth: [] }], summary: 'Revenue, users, template usage', responses: { 200: { description: 'Stats' } } } },
    '/admin/feedback': { get: { tags: ['Admin'], security: [{ cookieAuth: [] }], summary: 'List customer feedback', responses: { 200: { description: 'Feedback page' } } } },
    '/admin/feedback/{id}': { patch: { tags: ['Admin'], security: [{ cookieAuth: [] }], summary: 'Update feedback status', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Status updated' } } } },
  },
};
