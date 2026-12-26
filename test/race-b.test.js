const test = require('node:test');
const { finishes } = require('./driver');

for (const id of ['meyve', 'gece', 'balcik', 'zirve', 'ruzgar', 'yayli']) test(`${id} baştan sona bitirilebilir`, (tc) => finishes(id, tc));
