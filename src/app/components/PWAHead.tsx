import { useEffect } from 'react';
const pwaIcon = '/pwa-192x192.png';

export const PWAHead = () => {
  useEffect(() => {
    // Helper to create/update meta tags
    const setMeta = (name: string, content: string) => {
      let el = document.querySelector(`meta[name="${name}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute('name', name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    // Helper to create/update link tags
    const setLink = (rel: string, href: string) => {
      let el = document.querySelector(`link[rel="${rel}"]`);
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', rel);
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
    };

    // iOS WebClip / Fullscreen
    setMeta('apple-mobile-web-app-capable', 'yes');
    setMeta('mobile-web-app-capable', 'yes'); // Android Chrome
    setMeta('apple-touch-fullscreen', 'yes'); // iOS Safari
    setMeta('theme-color', '#F5F5F7'); // Match app background

    // Ensure icon is available for iOS (MUST be PNG, iOS ignores SVG)
    setLink('apple-touch-icon', pwaIcon);
    setLink('icon', pwaIcon);

    // 'default' shows standard iOS status bar (dark text on light bg).
    setMeta('apple-mobile-web-app-status-bar-style', 'default');
    setMeta('apple-mobile-web-app-title', '小心机');
    
    // Viewport tweaks for full screen web app
    // viewport-fit=cover is essential for notched phones (iPhone X+)
    setMeta('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover');

    // Prevent overscroll / pull-to-refresh in PWA
    document.documentElement.style.overscrollBehavior = 'none';
    document.body.style.overscrollBehavior = 'none';

  }, []);

  return null;
};