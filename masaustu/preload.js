'use strict';
// Oyun sayfasına açılan dar kapı. Sayfa dosyalara, komutlara ya da Electron'a erişemez.
const { contextBridge, ipcRenderer } = require('electron');

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) || '';
const EVENTS = ['state', 'login', 'go', 'shot', 'update', 'offline'];
const ask = (ch) => (...a) => ipcRenderer.invoke(ch, ...a), say = (ch) => (...a) => ipcRenderer.send(ch, ...a);
contextBridge.exposeInMainWorld('parkurApp', {
  version: arg('surum'), os: arg('os'), store: arg('magaza') === '1',
  state: ask('state'), set: ask('set'), secret: ask('secret'), saveClip: ask('clip'), system: ask('system'), login: ask('login'),
  ready: say('ready'), retry: say('retry'), activity: say('activity'), badge: say('badge'), flash: say('flash'), notify: say('notify'), friend: say('friend'), savePal: ask('pal'),
  folder: say('folder'), update: say('update'), relaunch: say('relaunch'),
  on: (ev, fn) => { if (EVENTS.includes(ev)) ipcRenderer.on(ev, (_, d) => fn(d)); },
});
