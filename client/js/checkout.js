/**
 * Checkout and the return page. The return page asks the server to
 * re-verify the provider charge before showing success.
 */
import { api, track } from './api.js';
import { toast } from './toast.js';
import { requireUser, bindLogout } from './shell.js';

bindLogout();
const user = await requireUser();
if (!user) throw new Error('redirect');

const params = new URLSearchParams(location.search);

if (location.pathname.endsWith('/return')) {
  const box = document.querySelector('#returnBox');
  try {
    const { data } = await api('/payments/verify', {
      method: 'POST',
      json: { reference: params.get('reference'), sessionId: params.get('session_id') || '' },
    });
    box.innerHTML = `<h1>Payment confirmed</h1><p>Your ${data.planId} purchase is unlocked.</p><a class="btn" href="${data.cvId ? `/builder?id=${data.cvId}` : '/dashboard'}">Back to your CV</a>`;
  } catch (err) {
    box.innerHTML = `<h1>Payment not confirmed</h1><p>${err.message}</p><a class="btn secondary" href="/billing">Billing</a>`;
  }
} else {
  const { data: pricing } = await api('/payments/pricing');
  const plans = pricing.plans.filter((plan) => plan.active !== false);
  const select = document.querySelector('#plan');
  select.innerHTML = plans.map((plan) => `<option value="${plan.id}">${plan.name} — ${pricing.currency} ${plan.price}</option>`).join('');
  if (params.get('plan')) select.value = params.get('plan');
  const cvField = document.querySelector('#cvField');
  const cvs = await api('/cvs?limit=50');
  const cvSelect = document.querySelector('#cvId');
  cvSelect.innerHTML = cvs.data.map((cv) => `<option value="${cv.id}">${cv.title}</option>`).join('');
  if (params.get('cv')) cvSelect.value = params.get('cv');
  const toggleCv = () => { cvField.hidden = select.value !== 'single'; };
  select.addEventListener('change', toggleCv);
  toggleCv();

  document.querySelector('#couponBtn').onclick = async () => {
    try {
      const { data } = await api('/payments/validate-coupon', {
        method: 'POST',
        json: { code: document.querySelector('#coupon').value, planId: select.value },
      });
      document.querySelector('#total').textContent = `${data.currency} ${data.total} after ${data.percentOff}% off`;
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  document.querySelector('#payBtn').onclick = async () => {
    try {
      track('checkout_start');
      const { data } = await api('/payments/checkout', {
        method: 'POST',
        json: {
          planId: select.value,
          cvId: select.value === 'single' ? cvSelect.value : undefined,
          couponCode: document.querySelector('#coupon').value,
        },
      });
      if (data.free) {
        location.href = '/billing?paid=1';
        return;
      }
      location.href = data.authorizationUrl;
    } catch (err) {
      toast(err.message, 'error');
    }
  };
}
