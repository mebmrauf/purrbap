const STYLE_ID = 'purrbap-focus-lens-style';

const FOCUS_LENS_CSS = `
/* YouTube surgical focus lens: hide home feed, sidebar, Shorts, comments, endscreens */
html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] ytd-browse[page-subtype="home"] ytd-rich-grid-renderer,
html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] ytd-reel-shelf-renderer,
html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] ytd-rich-section-renderer,
html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] ytd-mini-guide-entry-renderer a[title="Shorts"],
html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] ytd-guide-entry-renderer a[title="Shorts"],
html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] #secondary #related,
html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] #comments,
html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] .ytp-endscreen-content,
html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] .ytp-ce-element,
html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] ytd-merch-shelf-renderer {
  display: none !important;
}

html[data-purrbap-focus-lens="true"][data-purrbap-host*="youtube.com"] ytd-browse[page-subtype="home"]::before {
  content: "PurrBap Focus Lens active. Use the search bar above to find a lecture or tutorial.";
  display: block;
  max-width: 520px;
  margin: 72px auto;
  padding: 20px 24px;
  border-radius: 14px;
  background: rgba(250, 243, 231, 0.96);
  color: #2c2623;
  border: 1.5px solid #3b2f28;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  font-size: 14px;
  font-weight: 600;
  text-align: center;
}

/* Reddit surgical focus lens: hide right sidebar chatter & popular feeds */
html[data-purrbap-focus-lens="true"][data-purrbap-host*="reddit.com"] shreddit-feed[feed-type="popular"],
html[data-purrbap-focus-lens="true"][data-purrbap-host*="reddit.com"] aside[aria-label="Community information"],
html[data-purrbap-focus-lens="true"][data-purrbap-host*="reddit.com"] #right-sidebar-container {
  opacity: 0.08 !important;
  pointer-events: none !important;
}

/* Facebook surgical focus lens: hide Reels & Stories rails */
html[data-purrbap-focus-lens="true"][data-purrbap-host*="facebook.com"] [aria-label="Stories"],
html[data-purrbap-focus-lens="true"][data-purrbap-host*="facebook.com"] [aria-label="Reels"],
html[data-purrbap-focus-lens="true"][data-purrbap-host*="facebook.com"] div[data-pagelet="Stories"] {
  display: none !important;
}

/* X / Twitter surgical focus lens: hide Explore/Trending sidebar */
html[data-purrbap-focus-lens="true"][data-purrbap-host*="x.com"] [aria-label="Timeline: Trending now"],
html[data-purrbap-focus-lens="true"][data-purrbap-host*="twitter.com"] [aria-label="Timeline: Trending now"] {
  display: none !important;
}
`;

export function setFocusLensActive(active: boolean): void {
  const html = document.documentElement;
  if (!html) return;

  if (!active) {
    html.removeAttribute('data-purrbap-focus-lens');
    html.removeAttribute('data-purrbap-host');
    return;
  }

  let styleEl = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.textContent = FOCUS_LENS_CSS;
    (document.head || html).appendChild(styleEl);
  }

  html.setAttribute('data-purrbap-host', window.location.hostname.toLowerCase());
  html.setAttribute('data-purrbap-focus-lens', 'true');
}
