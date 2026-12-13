/** Landing interactions: mobile nav, template notes, live prices. */
import { api, track } from './api.js';
import './shell.js';

const feedbackForm = document.querySelector('#feedbackForm');
feedbackForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(feedbackForm);
  const status = document.querySelector('#feedbackStatus');
  const submitButton = feedbackForm.querySelector('[type="submit"]');
  submitButton.disabled = true;
  if (status) status.textContent = 'Sending…';
  try {
    await api('/feedback', {
      method: 'POST',
      json: {
        name: form.get('name'),
        email: form.get('email'),
        rating: Number(form.get('rating')),
        message: form.get('message'),
      },
    });
    feedbackForm.reset();
    if (status) status.textContent = 'Thanks — your feedback was sent privately to our team.';
  } catch (err) {
    if (status) status.textContent = err.message;
  } finally {
    submitButton.disabled = false;
  }
});

const notes = {
  classic: 'Single column, label-aligned contact, hollow bullets. This is the one built to be parsed.',
  modern: 'A sidebar for contact and skills. Still real text, with room for a photo.',
  minimal: 'The same facts, with the rules taken away.',
  executive: 'Serif, centered name, a brass line under each section.',
  creative: 'Accent color, skill pills, optional photo.',
  compact: 'Tighter type for a long career that still has to fit.',
};

document.querySelectorAll('[data-template]').forEach((button) => {
  button.addEventListener('click', () => {
    document.querySelectorAll('[data-template]').forEach((el) => el.setAttribute('aria-pressed', 'false'));
    button.setAttribute('aria-pressed', 'true');
    const note = document.querySelector('#templateNote');
    if (note) note.textContent = notes[button.dataset.template] || '';
    track('template_pick', button.dataset.template);
  });
});

const prices = document.querySelectorAll('[data-plan-price]');
api('/payments/pricing').then(({ data }) => {
  const symbol = data.currency === 'GHS' ? 'GH₵' : `${data.currency} `;
  for (const node of prices) {
    const plan = data.plans.find((item) => item.id === node.dataset.planPrice);
    if (plan) node.textContent = `${symbol}${plan.price}`;
  }
}).catch(() => {});

track('page_view');
