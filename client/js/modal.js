/** Accessible-enough dialog. Focus moves to the dialog; Escape closes it. */
export function openModal(title, bodyHtml, onMount) {
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" tabindex="-1">
    <h2 style="font-family:var(--serif);margin-top:0"></h2>
    <div class="modal-body"></div>
  </div>`;
  back.querySelector('h2').textContent = title;
  back.querySelector('.modal-body').innerHTML = bodyHtml;
  const close = () => back.remove();
  back.addEventListener('click', (event) => {
    if (event.target === back || event.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', function onKey(event) {
    if (event.key === 'Escape') {
      close();
      document.removeEventListener('keydown', onKey);
    }
  });
  document.body.appendChild(back);
  back.querySelector('.modal').focus();
  onMount?.(back, close);
  return { close, root: back };
}
