#!/usr/bin/env python3
"""Собирает страницы сайта: / (короткая главная), /how, /features, /roles, /safety, /faq, /about.
Тексты секций берёт из scripts/site-src.html (исходник бывшей длинной главной), общие шапка и подвал — здесь.
Запуск из корня проекта: python3 scripts/build-pages.py"""
import re, pathlib
R = pathlib.Path(__file__).resolve().parent.parent
SRC = (R / 'scripts/site-src.html').read_text(encoding='utf8')
HEAD_JSONLD = re.search(r'<script type="application/ld\+json">.*?</script>', SRC, re.S).group(0)

def sec(sel):
    m = re.search(r'<section class="%s".*?</section>' % sel, SRC, re.S); assert m, sel; return m.group(0)
def inner(html): return re.sub(r'^<section[^>]*>|</section>$', '', html.strip())

NAV = [('/features', 'Возможности'), ('/how', 'Как работает'), ('/roles', 'Для кого'), ('/safety', 'Безопасность'), ('/connect', 'Школам'), ('/faq', 'Вопросы')]
def header(cur):
    links = ''.join('<a href="%s"%s>%s</a>' % (h, ' aria-current="page"' if h == cur else '', t) for h, t in NAV)
    return f'''<header class="nav" id="nav">
  <a class="logo" href="/" aria-label="SABAK+ — на главную"><img src="/img/logo-mark-96.png" alt="" width="30" height="30">SABAK<b>+</b></a>
  <nav id="menu" aria-label="Разделы">{links}<a class="menu-cta" href="/connect">Оставить заявку</a></nav>
  <div class="navbtns"><a class="pill alt" href="/app?demo=1">Демо</a><a class="pill" href="/app">Попробовать</a></div>
  <button class="burger" id="burger" aria-label="Меню" aria-expanded="false" aria-controls="menu"><i></i><i></i></button>
</header>'''
FOOT = '''<footer class="foot"><div class="wrap"><div class="logo">SABAK<b>+</b></div><p>Электронный дневник для школ Кыргызстана · Бишкек</p><p>Создатель: muradil.ovv · Abdusamat Muradil</p><p><a href="/app?demo=1">Демо</a> · <a href="/app">Войти</a> · <a href="/about">О проекте</a> · <a href="/updates">Хроника</a> · <a href="/privacy">Конфиденциальность</a></p></div></footer>'''
CTA = '''<section class="sec cta-end"><div class="wrap"><h2 class="h2">Попробуйте — это займёт десять секунд.</h2><div class="cta"><a class="btn primary xl" href="/app">Попробовать <span aria-hidden="true">→</span></a><a class="btn alt xl" href="/app?demo=1">Открыть демо</a></div></div></section>'''

def head(title, desc, slug, extra=''):
    return f'''<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="https://sabak-plus.vercel.app{slug}">
<meta name="robots" content="index, follow">
<meta name="theme-color" content="#F3F5F9">
<meta property="og:type" content="website"><meta property="og:site_name" content="SABAK+"><meta property="og:title" content="{title}"><meta property="og:description" content="{desc}"><meta property="og:url" content="https://sabak-plus.vercel.app{slug}"><meta property="og:image" content="https://sabak-plus.vercel.app/og.png">
<link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/icons/icon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
<link rel="preload" href="/fonts/inter-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/css/landing.css"><link rel="stylesheet" href="/css/pages.css"><link rel="stylesheet" href="/css/landing-zhd.css">
{extra}</head>
<body>
<a class="skip" href="#main">Перейти к содержимому</a>
<div class="progress" aria-hidden="true"><i></i></div>
'''
def page(slug, title, desc, eyebrow, h1, lead, body, script=''):
    return (head(title + ' — SABAK+', desc, slug) + header(slug) + f'''
<main id="main">
<section class="pg"><div class="wrap"><p class="eyebrow">{eyebrow}</p><h1 class="mega">{h1}</h1><p class="lead">{lead}</p></div></section>
{body}
{CTA}
</main>
{FOOT}
<script src="/js/site.js" defer></script>{script}
</body>
</html>
''')
def wrap(inner_html, cls=''): return f'<section class="sec {cls}"><div class="wrap">{inner_html}</div></section>'
def strip_h2(html): return re.sub(r'<h2 class="h2[^>]*>.*?</h2>', '', html, count=1, flags=re.S)
def strip_eyebrow(html): return re.sub(r'<p class="eyebrow[^>]*>.*?</p>', '', html, count=1, flags=re.S)

out = {}
# ---------- Возможности
bento = re.search(r'<div class="bento">.*?</div>\s*</div></section>', sec('bento-s'), re.S).group(0)
bento = re.sub(r'</div>\s*</div></section>$', '</div>', bento)
a11y_lead = re.search(r'<p class="lead rv">(.*?)</p>', sec('a11y'), re.S).group(1)
out['features'] = page('/features', 'Возможности', 'Что есть в SABAK+: аналитика, расписание, доступность, два языка, работа без интернета, анонимная почта и цифровое дело ученика.',
  'Возможности', 'Всё, что нужно школе', 'Один продукт вместо нескольких таблиц и мессенджеров.',
  wrap(bento) + wrap('<h2 class="h2">Удобно каждому</h2><p class="lead dark">' + a11y_lead + '</p><p class="micro">Темы оформления: «Жаңы дем» (по умолчанию), «Бумажная», контрастная, тёмная, жёлтое на чёрном. Настройки — в разделе «Доступность» внутри приложения.</p>', 'light'))
# ---------- Как работает
steps = re.search(r'<div class="story-steps">(.*?)</div>\s*</section>', sec('story'), re.S).group(1)
calc = inner(sec('try light'))
calc = strip_eyebrow(calc)
out['how'] = page('/how', 'Как это работает', 'Как SABAK+ считает четвертную оценку, объясняет каждую оценку, помогает учителю и работает без интернета. Можно потрогать расчёт.',
  'Как это работает', 'От оценки до итога четверти', 'Шесть шагов и маленький калькулятор, чтобы потрогать расчёт самому.',
  wrap('<div class="cards">' + steps + '</div>') + wrap(calc, 'light'), '<script src="/js/site-pages.js" defer></script>')
# ---------- Для кого
roles = strip_eyebrow(strip_h2(inner(sec('roles'))))
out['roles'] = page('/roles', 'Для кого', 'Что SABAK+ даёт ученику, родителю, учителю и администрации школы.', 'Для кого', 'Четыре роли. Один продукт.', 'Выберите, кто вы, и посмотрите, что вам доступно.', wrap(roles))
# ---------- Безопасность
trust = strip_eyebrow(strip_h2(inner(sec('trust'))))
out['safety'] = page('/safety', 'Безопасность', 'Закрытая школа: ключ школы, директор, одноразовые коды для учителей, родителей и учеников, журнал аудита.', 'Закрытая школа', 'Чужой человек не попадёт в администрацию', 'Доступ открывает человек, а не сайт: каждый следующий уровень выдаётся по коду от предыдущего.', wrap(trust))
# ---------- Вопросы
faq = strip_h2(inner(sec('faq light')))
out['faq'] = page('/faq', 'Частые вопросы', 'Ответы на частые вопросы о SABAK+: установка, интернет, ИИ, данные, языки.', 'Вопросы и ответы', 'Частые вопросы', 'Если не нашли ответ, напишите оператору в WhatsApp.', wrap(faq))
# ---------- О проекте
stats = strip_h2(inner(sec('stats light')))
stats = re.sub(r'<h2.*?</h2>', '', stats, flags=re.S)
creator = re.search(r'<div class="sdg rv">.*?</div>', sec('finale'), re.S).group(0)
quote = re.search(r'<p class="words big" data-words>(.*?)</p>', sec('finale'), re.S).group(1)
out['about'] = page('/about', 'О проекте', 'Зачем сделан SABAK+: опрос пользователей Э-Күндөлүк и идея проекта.', 'О проекте', 'Зачем мы это делаем', quote,
  wrap('<h2 class="h2">Мы спросили людей</h2>' + stats, 'light') + wrap(creator), '<script src="/js/site-pages.js" defer></script>')

for k, v in out.items(): (R / (k + '.html')).write_text(v, encoding='utf8')

# ---------- Главная: коротко
home = head('SABAK+ — электронный дневник для школ Кыргызстана',
  'SABAK+ — электронный дневник: оценки без задержек, понятный расчёт четвертной, расписание как в бумажном дневнике, работа без интернета. Попробуйте демо.', '/',
  '<link rel="preload" href="/fonts/oswald-700.woff2" as="font" type="font/woff2" crossorigin>\n' + HEAD_JSONLD + '\n') + header('/') + f'''
<main id="main">
<section class="hero simple" id="hero"><div class="hero-in">
  <p class="eyebrow">Электронный дневник для школ Кыргызстана</p>
  <h1 class="mega">Дневник, <span class="grad">который не мешает</span> учиться.</h1>
  <p class="lead">Оценки без задержек, понятно за что каждая, расписание как в бумажном дневнике. Работает на телефоне и даже без интернета.</p>
  <div class="cta"><a class="btn primary" href="/app">Попробовать <span aria-hidden="true">→</span></a><a class="btn alt" href="/app?demo=1">Демо</a></div>
  <p class="cta2"><a class="btn line" href="/connect">Подключить школу</a></p>
</div></section>

<section class="sec"><div class="wrap">
  <div class="trio">
    <article class="tile"><span class="ic">📊</span><h3>Понятные оценки</h3><p>Видно каждую оценку и как получилась итоговая. Контрольная весит вдвое больше.</p></article>
    <article class="tile"><span class="ic">🗓️</span><h3>Расписание и задания</h3><p>Уроки, домашние задания и посещаемость в одном месте, как в бумажном дневнике.</p></article>
    <article class="tile"><span class="ic">📶</span><h3>Работает без интернета</h3><p>Если связь пропала, изменения сохранятся и отправятся сами.</p></article>
  </div>
</div></section>

<section class="sec light"><div class="wrap">
  <h2 class="h2">Узнать больше</h2>
  <div class="linkgrid">
    <a class="lk" href="/how"><b>Как это работает</b><span>Шесть шагов и калькулятор оценки</span></a>
    <a class="lk" href="/features"><b>Возможности</b><span>Аналитика, расписание, два языка</span></a>
    <a class="lk" href="/roles"><b>Для кого</b><span>Ученик, родитель, учитель, администрация</span></a>
    <a class="lk" href="/safety"><b>Безопасность</b><span>Как школа защищена от чужих</span></a>
    <a class="lk" href="/faq"><b>Вопросы</b><span>Ответы на частые вопросы</span></a>
    <a class="lk" href="/about"><b>О проекте</b><span>Зачем сделан SABAK+</span></a>
  </div>
</div></section>
{CTA}
</main>
{FOOT}
<script src="/js/site.js" defer></script>
</body>
</html>
'''
(R / 'index.html').write_text(home, encoding='utf8')
print('ok', list(out) + ['index'])
