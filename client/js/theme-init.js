/** Apply the saved theme before paint so the page does not flash. */
(function () {
  try {
    var stored = localStorage.getItem('cvforge-theme');
    var theme = stored || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', theme);
  } catch (err) {
    document.documentElement.setAttribute('data-theme', 'light');
  }
})();
