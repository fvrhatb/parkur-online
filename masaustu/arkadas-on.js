'use strict';
// Masaüstü arkadaşının penceresine açılan kapı: yalnızca kendi hareketleri ve tıklamaları.
const { contextBridge, ipcRenderer } = require('electron');
const say = (ch) => (v) => ipcRenderer.send('dost:' + ch, v);
contextBridge.exposeInMainWorld('dost', {
  ready: say('hazir'), grab: say('tut'), drop: say('birak'), open: say('ac'), menu: say('menu'), answer: say('haber'),
  on: (ev, fn) => { if (['kur', 'hal', 'baloncuk'].includes(ev)) ipcRenderer.on('dost:' + ev, (_, d) => fn(d)); },
});
