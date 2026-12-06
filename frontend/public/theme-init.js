// C-02 dark mode: set the theme class before the first paint, so a dark-theme user never
// sees a white flash. Loaded as a file because the CSP allows no inline script. The app
// keeps it in step afterwards (src/app/theme.ts uses the same key and values).
;(function () {
  var choice = 'system'
  try {
    choice = localStorage.getItem('crm.theme') || 'system'
  } catch (e) {
    // Storage blocked: follow the system.
  }
  var dark =
    choice === 'dark' ||
    (choice === 'system' &&
      !!window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.classList.toggle('dark', dark)
})()
