#!/usr/bin/env python3
"""Генератор css/zhd.css («Жаңы дем»). Читает старые стили, находит резкие места
(толстые чёрные рамки, жёсткие смещённые тени, сплошной чёрный фон, ЗАГЛАВНЫЕ буквы)
и пишет мягкие замены под html[data-contrast=std]. Запуск: python3 scripts/gen-zhd.py
Результат: scripts/zhd/auto.css, затем склейка head + auto + tail в css/zhd.css."""
import re, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ['app.css', 'v8.css', 'v11.css', 'un.css']
SCOPE = 'html[data-contrast=std] '

def blocks(css, media=''):
    """Рекурсивно отдаёт (media, selector, body) для каждого правила."""
    i, n = 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0: break
        sel = css[i:j].strip(); depth = 1; k = j + 1
        while k < n and depth:
            depth += {'{': 1, '}': -1}.get(css[k], 0); k += 1
        body = css[j + 1:k - 1]
        if sel.startswith('@media'): yield from blocks(body, sel)
        elif sel.startswith('@'): pass          # @font-face, @keyframes — пропускаем
        else: yield media, sel, body
        i = k

def decls(body): return [d.strip() for d in re.split(r';(?![^(]*\))', body) if d.strip()]

def fix(d):
    p, _, v = d.partition(':'); p = p.strip(); v = v.strip()
    if re.fullmatch(r'border(-top|-right|-bottom|-left)?', p) and re.search(r'\d+(\.\d+)?px solid var\(--ink\)', v):
        return f"{p}:{re.sub(r'\d+(\.\d+)?px solid var\(--ink\)', '1px solid var(--zline)', v)}"
    if p == 'box-shadow' and re.search(r'-?\d+px -?\d+px 0', v): return 'box-shadow:var(--zsh)'
    if p in ('background', 'background-color') and v in ('var(--ink)', '#0B0B0B', '#0b0b0b', '#000'): return f'{p}:var(--zdark)'
    if p == 'text-transform' and v == 'uppercase': return 'text-transform:none;letter-spacing:normal'
    return None

out = ['/* AUTO — создано scripts/gen-zhd.py, руками не править */']
for f in SRC:
    for media, sel, body in blocks(re.sub(r'/\*.*?\*/', '', (ROOT / 'css' / f).read_text(encoding='utf8'), flags=re.S)):
        if sel.startswith(('html[data-', ':root', '*', '@')): continue
        fx = [x for x in (fix(d) for d in decls(body)) if x]
        if not fx: continue
        s = ',\n'.join(SCOPE + x.strip() for x in sel.split(',') if x.strip())
        rule = f"{s}{{{';'.join(fx)}}}"
        out.append(f"{media}{{{rule}}}" if media else rule)
(ROOT / 'scripts/zhd/auto.css').write_text('\n'.join(out) + '\n', encoding='utf8')
parts = [(ROOT / 'scripts/zhd' / n).read_text(encoding='utf8') for n in ('head.css', 'auto.css', 'tail.css')]
(ROOT / 'css/zhd.css').write_text('\n'.join(parts), encoding='utf8')
print('zhd.css', sum(len(p) for p in parts), 'bytes')
