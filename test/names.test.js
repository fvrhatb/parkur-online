const test = require('node:test');
const assert = require('node:assert');
const { checkName } = require('../server/names');
const { cleanName } = require('../server/RoomManager');

test('küfür ve kaçışları yakalanır', () => {
  for (const n of ['amk', 'AMK61', 'a.m.k', 'a m k', 'siktir git', 'S1KT1R', 'SIKTIR', 'siiiktir', 's.i.k.t.i.r', 'Orospu', '0r0spu', 'or0spuuu', 'piç', 'p1c', 'yarrak', 'Göt', 'İBNE', 'fuck', 'FuUuck', 'f*ck fuck',
    'n1gger', 'nigga', 'hitler', 'аmk', 'şıllık oç', 'oç', 'amına koyim', 'sikerim', 'Pezevenk34', 'xXsikXx sik', 'porno', 'aq', 'kahpe']) assert.equal(checkName(n), 'bad', n);
});
test('yetkiliyi andıran adlar ayrılmış', () => {
  for (const n of ['Kurucu', 'admin', '4dm1n', 'Adminn', 'xAdminx', 'YÖNETİCİ', 'Moderatör', 'mod', 'Mod Ali', 'Yetkili', 'Parkur Online', 'bot', 'Bot 5', 'Sistem', 'Owner', 'k.u.r.u.c.u']) assert.equal(checkName(n), 'reserved', n);
});
test('zararsız adlar geçer', () => {
  for (const n of ['Klasik', 'Eksik', 'Eksiktir', 'Aşık', 'Aşık Veysel', 'Kaşık', 'Müzik', 'Bisiklet', 'Sıkı Dostum', 'Sıkıcı', 'Sıkıntı yok', 'Amasya', 'Amca', 'Amine', 'Amina', 'Kamil', 'Nigar', 'Badminton', 'Modern',
    'Robot', 'Picasso', 'Pikachu', 'Cumali', 'Götürüm', 'Analiz', 'Banana', 'Ananas', 'Ayarak', 'Oyuncu', 'Test', 'P1', 'Ali61', 'Şimşek', 'Zıpzıp', 'Ferhat', 'Ördek', 'Ocak', 'Yaramaz', 'Hızlı Kaplan', 'Osman', 'Essex',
    'Dilara', 'Gotik', 'Kapıcı', 'Peacock', 'Mehmet 34', 'Sokak', 'İbrahim', 'Serdar', 'Asker', 'Fizik', 'Sikke', 'Komodo', 'Modacı', 'Botan', 'Botanik', 'Isı', 'Pusula', 'Sahipsiz', 'Çiçek', 'Tasarım', 'Kasım', 'Nisan', 'Işıl']) assert.equal(checkName(n), null, n);
});
test('misafirde uygunsuz ad Oyuncu olur', () => {
  assert.equal(cleanName('siktir', 14), 'Oyuncu');
  assert.equal(cleanName('Kurucu', 14), 'Oyuncu');
  assert.equal(cleanName('  Ali   Veli ', 14), 'Ali Veli');
});
