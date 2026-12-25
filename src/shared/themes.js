'use strict';
// The looks you can choose in Settings > Appearance. Their colors are at the top of styles.css:
// [data-theme="navy"], [data-hl="blue"]... `npm run test:theme` checks that they are all there and
// that every text can be read on them.
(function shared(root) {
  const THEMES = {
    DEFAULT: 'black',
    DEFAULT_COLOR: 'gold',
    names: ['auto', 'black', 'graphite', 'navy', 'emerald', 'plum', 'glass', 'light'],
    colors: ['gold', 'green', 'blue', 'purple', 'pink', 'orange'],
    /** 'auto' is light when Windows uses its light mode for apps, and black otherwise. */
    resolve: (name, windowsIsLight) => (name === 'auto' ? (windowsIsLight ? 'light' : 'black') : name),
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = THEMES;
  else root.THEMES = THEMES;
}(typeof window === 'undefined' ? globalThis : window));
