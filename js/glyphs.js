// Автозамена эмодзи на SVG-иконки (система иконок из пакета Али). Меняет только вид текстовых узлов:
// данные, значения полей, атрибуты действий, аватары, реакции и выбор эмодзи не трогаются.
import { uiIcon } from './ui-icons.js';
const glyphs = {'📘':'book','📚':'book','📖':'book','📝':'file','📄':'file','🧾':'file','📅':'calendar','🗓':'calendar','🎓':'cap','🏫':'school','👪':'users','👥':'users','📣':'news','📰':'news','🔔':'bell','🔑':'key','🔒':'lock','👁':'eye','🖨':'print','🗑':'trash','🧹':'trash','⚠':'alert','🏆':'trophy','🏅':'trophy','🥇':'trophy','🎁':'gift','🔥':'flame','📌':'pin','📷':'camera','🖼':'image','💻':'computer','🎨':'pen','✏':'pen','✎':'pen','⚛':'atom','🔬':'atom','🧪':'atom','🧬':'dna','➗':'math','🏛':'history','✉':'mail','🗄':'folder','📎':'file','🪙':'coin','⭐':'star','🌟':'star','✨':'star','🎯':'check','🎉':'trophy','🚀':'arrow','⏳':'clock','🕓':'clock','🔍':'search','⚙':'settings','📊':'chart','📶':'wifi','💬':'voice','🗨':'voice','🗣':'voice','🔤':'language','🚪':'arrow','☼':'sun'};
const pattern = new RegExp('(' + Object.keys(glyphs).join('|') + ')\\uFE0F?', 'gu');
const SKIP = 'svg,script,style,textarea,input,select,[contenteditable],.uav,.egrid,.emo,.un-feed,.un-post,.sabak-glyph,[data-keep-emoji]';
export function polishIcons(root = document) {
  if (document.body && document.body.classList.contains('un-on')) return;
  const candidates = root.querySelectorAll('button,a,h1,h2,h3,h4,.em,.pe-i,.op-i,.tile .ic,.step .ic,.ic,.dr-sj,[aria-hidden="true"]');
  for (const el of candidates) {
    if (el.closest(SKIP)) continue;
    for (const node of Array.from(el.childNodes)) {
      if (node.nodeType !== 3) continue;
      const str = node.nodeValue; pattern.lastIndex = 0;
      if (!pattern.test(str)) continue;
      pattern.lastIndex = 0;
      const frag = document.createDocumentFragment(); let end = 0;
      for (const m of str.matchAll(pattern)) {
        frag.append(document.createTextNode(str.slice(end, m.index)));
        const span = document.createElement('span'); span.className = 'sabak-glyph'; span.setAttribute('aria-hidden', 'true'); span.innerHTML = uiIcon(glyphs[m[1]]);
        frag.append(span); end = m.index + m[0].length;
      }
      frag.append(document.createTextNode(str.slice(end))); node.replaceWith(frag);
    }
  }
}
// Приложение перерисовывается целиком: следим за #app и обновляем иконки после каждой отрисовки
if (typeof document !== 'undefined') {
  const start = () => {
    polishIcons();
    const app = document.getElementById('app');
    if (!app) return;
    let queued = false;
    const obs = new MutationObserver(() => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; obs.disconnect(); try { polishIcons(app); } finally { obs.observe(app, { childList: true, subtree: true, characterData: true }); } }); });
    obs.observe(app, { childList: true, subtree: true, characterData: true });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
}
