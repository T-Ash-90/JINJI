/* -------------------------
   Theme Logic
------------------------- */

const THEME_KEY = "jinji.theme";

// Icons injected into the toggle button (SVGs keep them crisp at any zoom)
const ICON_MOON = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
       stroke-linecap="round" stroke-linejoin="round" width="20" height="20">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
  </svg>`; // shown in light mode: click for dark

const ICON_SUN = `
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
       stroke-linecap="round" stroke-linejoin="round" width="20" height="20">
    <circle cx="12" cy="12" r="5"/>
    <line x1="12" y1="1" x2="12" y2="3"/>
    <line x1="12" y1="21" x2="12" y2="23"/>
    <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/>
    <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/>
    <line x1="1" y1="12" x2="3" y2="12"/>
    <line x1="21" y1="12" x2="23" y2="12"/>
    <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/>
    <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>
  </svg>`; // shown in dark mode: click for light

export function applyTheme(theme) {
    const root = document.documentElement;

    if (theme === "dark") {
        root.dataset.theme = "dark";
    } else {
        delete root.dataset.theme; // falls back to :root (light)
    }

    const toggle = document.getElementById("theme-toggle");
    if (toggle) {
        toggle.innerHTML = theme === "dark" ? ICON_SUN : ICON_MOON;
    }
}

export function currentTheme() {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function saveTheme(theme) {
    try {
        if (theme === "dark") {
            localStorage.setItem(THEME_KEY, "dark");
        } else {
            localStorage.removeItem(THEME_KEY); // absent = light default
        }
    } catch {} // storage unavailable — theme still applies this session
}

export function initTheme() {
    const saved = (() => {
        try {
            return localStorage.getItem(THEME_KEY);
        } catch {
            return null;
        }
    })();

    applyTheme(saved === "dark" ? "dark" : "light");

    const toggle = document.getElementById("theme-toggle");
    if (toggle) {
        toggle.addEventListener("click", () => {
            const next = currentTheme() === "dark" ? "light" : "dark";
            applyTheme(next);
            saveTheme(next);
        });
    }
}
