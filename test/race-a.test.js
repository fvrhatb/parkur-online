const test = require('node:test');
const { finishes } = require('./driver');

for (const id of ['seker', 'kapi', 'tepe', 'sarkac', 'pist']) test(`${id} baştan sona bitirilebilir`, (tc) => finishes(id, tc));
