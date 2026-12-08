// Страховка: если сервер не знает адрес вида /v/<код> (QR на удостоверении), открываем проверку удостоверения в приложении.
(function(){var m=location.pathname.match(/^\/v\/([A-Za-z0-9.\-_]+)\/?$/);if(m){document.getElementById('t').textContent='Проверяем удостоверение…';document.getElementById('d').textContent='Одну секунду.';location.replace('/app#/v/'+m[1]);}})();
