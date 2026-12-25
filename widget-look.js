'use strict';
/* Shared by both floating widgets: which theme they wear, and the choices the
   main window keeps for a few of them (Hardware's screen, day or night glass and
   rays). Both windows read the same storage, so nothing has to be sent over. */
const WIDGET_DARK = ['dark', 'space', 'ember', 'moss', 'dusk', 'cherry', 'abyss', 'station', 'airport', 'isfahan', 'needle'];
let widgetTheme = 'light';

function dressWidget(theme) {
  widgetTheme = theme || 'light';
  const kept = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
  const on = (cls, yes) => document.body.classList.toggle(cls, !!yes);
  const hour = new Date().getHours(), light = kept('sgLight'), is = (id) => widgetTheme === id;
  const glassNight = is('glass') && (light === 'night' || (light === 'clock' && (hour < 7 || hour >= 19)));

  document.body.dataset.theme = widgetTheme;
  on('dark', WIDGET_DARK.includes(widgetTheme) || glassNight);
  on('pond', is('pond'));
  on('space', is('space'));
  on('w-night', glassNight || (is('tokyo') && kept('tkGround') === 'night'));
  on('w-crt', is('hardware') && kept('hwScreen') !== 'clean');
  on('w-crt-soft', is('hardware') && kept('hwScreen') !== 'full');   // light unless told otherwise
}

window.addEventListener('storage', () => dressWidget(widgetTheme));
setInterval(() => dressWidget(widgetTheme), 5 * 60 * 1000);   // glass set to follow the clock
