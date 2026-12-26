// Sistem testinin kararı: ölçülen kare hızlarından grafik ayarı, not ve puan. Ölçümü public/js/sinama.js yapar.
/** Hafiften ağıra. min: yalnızca low da ağır gelirse; çözünürlüğü de düşürür. */
export const LEVELS = ['min', 'low', 'mid', 'high', 'ultra'];
export const NOTES = {
  ultra: { note: 'S', name: 'Ultra', text: 'Bilgisayarın canavar gibi. Her şey en yüksekte.' },
  high: { note: 'A', name: 'Yüksek', text: 'Güçlü bilgisayar. Gölgeler ve efektler tam.' },
  mid: { note: 'B', name: 'Orta', text: 'Dengeli. Görüntü net, gölgeler biraz sade.' },
  low: { note: 'C', name: 'Düşük', text: 'Akıcı oynaman için gölgeleri kapattım.' },
  min: { note: 'D', name: 'En hafif', text: 'Akıcı oynaman için görüntüyü olabildiğince sadeleştirdim.' },
};
/**
 * fps: { min?, low, mid, high, ultra } ölçülen kare/sn, ölçülmeyen yoktur; hz: ekranın yenileme hızı.
 * Önce ekranı payıyla dolduran en ağır kademe aranır, yoksa en az 75 veren en ağırı seçilir.
 */
export function decide(fps, hz) {
  const goal = Math.max(70, Math.min(144, hz || 60) * 1.15), top = [...LEVELS].reverse(), ok = (min) => top.find((q) => fps[q] >= min);
  const quality = ok(goal) || ok(75) || (fps.low >= 45 || !fps.min ? 'low' : 'min'), got = Math.round(fps[quality] || 0);
  // Puan hep aynı işten çıkar ki bilgisayarlar karşılaştırılabilsin; üst kademeyi açamayan yarım puan alır
  const base = fps.high ? fps.high : (fps.mid || fps.low || fps.min || 0) / 2;
  return { quality, got, cap: got < 36 ? 30 : 0, score: Math.max(1, Math.min(9999, Math.round(base * 10))), ...NOTES[quality] };
}
/** "ANGLE (NVIDIA, NVIDIA GeForce RTX 4050 Laptop GPU (0x000028A1) Direct3D11 vs_5_0 ps_5_0, D3D11)" → "NVIDIA GeForce RTX 4050 Laptop GPU" */
export function gpuName(raw) {
  const m = /^ANGLE \([^,]*, (.+?)(?: \(0x[0-9a-f]+\))?(?: Direct3D.*| OpenGL.*| Vulkan.*)?(?:, [^,]*)?\)$/i.exec(String(raw || ''));
  return (m ? m[1] : String(raw || 'Bilinmiyor')).replace(/\((R|TM)\)/gi, '').replace(/\s+/g, ' ').trim().slice(0, 60);
}
/** "13th Gen Intel(R) Core(TM) i5-13420H" → "Intel Core i5-13420H" */
export const cpuName = (raw) => String(raw || 'Bilinmiyor').replace(/\((R|TM)\)|\d+th Gen |CPU|Processor|\d+-Core| @.*$/gi, '').replace(/\s+/g, ' ').trim().slice(0, 48);
