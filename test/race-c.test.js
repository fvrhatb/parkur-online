const test = require('node:test');
const { finishes } = require('./driver');

for (const id of ['tren', 'langirt', 'kaydirak', 'yildiz']) test(`${id} baştan sona bitirilebilir`, (tc) => finishes(id, tc));
