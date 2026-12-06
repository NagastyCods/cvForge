/** Public CV. Only rendered when the owner has turned the link on. */
import { renderCv } from '/shared/templates/render.js';

const slug = location.pathname.split('/').filter(Boolean).pop();
const root = document.querySelector('#publicRoot');

try {
  const response = await fetch(`/api/v1/public/${encodeURIComponent(slug)}`);
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error?.message || 'Not found');
  const cv = payload.data;
  document.title = `${cv.content?.personal?.fullName || cv.title} — CV`;
  root.innerHTML = renderCv({
    templateId: cv.templateId,
    theme: cv.theme,
    content: cv.content,
    sectionOrder: cv.sectionOrder,
    hiddenSections: cv.hiddenSections,
  }, { photoSrc: cv.photoUrl });
} catch (err) {
  root.innerHTML = `<p>${err.message}</p><p><a href="/">CVForge</a></p>`;
}

document.querySelector('#printBtn')?.addEventListener('click', () => window.print());
