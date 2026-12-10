/** Theme toggle shared by every page that includes a [data-theme-toggle] button. */
export function bindThemeToggle(button = document.querySelector('[data-theme-toggle]')) {
  if (!button) return;
  const paint = () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    button.setAttribute('aria-pressed', dark ? 'true' : 'false');
    const mode = dark ? 'Light' : 'Dark';
    button.setAttribute('aria-label', `Switch to ${mode.toLowerCase()} mode`);
    button.innerHTML = `<i class="fa-solid ${dark ? 'fa-sun' : 'fa-moon'}" aria-hidden="true"></i><span>${mode}</span>`;
  };
  paint();
  button.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('cvforge-theme', next);
    paint();
  });
}

bindThemeToggle();
