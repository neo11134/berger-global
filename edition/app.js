const $=s=>document.querySelector(s), box=$('#modal'),inside=$('#inside');
$('#menu').onclick=()=>$('nav').classList.toggle('open');
$('nav').onclick=()=>$('nav').classList.remove('open');
const products=[
['Склад','Автономный погрузчик','Перевозка палет между приёмкой, стеллажами и отгрузкой.','Погрузчик получает задание, находит палету и доставляет её к нужному стеллажу.','Вес и габариты палеты, ширина проходов, высота хранения и число рейсов за смену.','Проверить захват вашей палеты и проезд в самом узком месте.'],
['Производство','Робот-манипулятор','Повторяющиеся операции на производственной линии.','Захват берёт деталь из одной позиции, переносит её и устанавливает в оснастку. Под конкретную деталь подбирают инструмент.','Масса детали, требуемая точность, расстояние переноса и время на операцию.','Оценить точность установки на серии одинаковых деталей.'],
['Клининг','Робот для уборки пола','Регулярная уборка холлов, торговых залов и коридоров.','Для отеля можно задать маршрут по холлу, определить зоны уборки и подобрать время между заездами гостей.','Площадь, тип покрытия, ширина проходов и доступ к воде.','Посмотреть, как робот проходит у мебели, и проверить качество уборки на вашем покрытии.'],
['Интерьер','Мебель для переговорной','Столы и кресла под размеры помещения и формат встреч.','По плану комнаты подбираем размер стола, количество мест и расположение выводов для подключения техники.','План помещения, число мест, пожелания по отделке и срок комплектации.','Сверить образцы материалов и проверить расстояния между креслами.']];
let current=0;const slides=[['port','Оборудование<br><em>со всего мира</em>',$('#lead').textContent],['fork','Автоматизация<br>склада','Посмотрите, как погрузчик принимает задание, распознаёт палету и перемещает груз.'],['clean','Уборка больших<br>пространств','Подберите робота под площадь, покрытие и режим работы вашего объекта.']];
function slide(step){current=(current+step+3)%3;$('.hero').classList.toggle('other',!!current);let [img,title,desc]=slides[current];$('#cover').style.backgroundImage='url(edition/'+img+'.webp)';$('#cover').style.backgroundPosition=current?'center 62%':'center';$('h1').innerHTML=title;$('#lead').textContent=desc;$('#num').textContent='0'+(current+1);$('.track div').style.width=(current+1)*100/3+'%';$('.actions .btn').textContent=current?'Смотреть решение':'Смотреть каталог';$('.play').style.visibility=current?'hidden':'visible'}
$('.actions .btn').onclick=e=>{if(current){e.preventDefault();show(current===1?0:2)}};
let touch;$('.hero').ontouchstart=e=>touch=e.touches[0].clientX;$('.hero').ontouchend=e=>{let dx=e.changedTouches[0].clientX-touch;if(Math.abs(dx)>65)slide(dx>0?-1:1)};
function list(k=-1){$('#tabs').innerHTML=['Все решения',...products.map(p=>p[0])].map((s,i)=>'<button class="'+(k===i-1?'active':'')+'" onclick="list('+(i-1)+')">'+s+'</button>').join('');$('#catalog').innerHTML=products.map(([tag,title,text],i)=>k===-1||k===i?'<button class="card" onclick="show('+i+')"><div data-tag="'+tag+'" class="photo p'+i+'"></div><h3>'+title+'</h3><p>'+text+'</p><span class="plain">'+(i?'Подробнее':'Этапы работы')+'</span></button>':'').join('');($('#tabs').scrollLeft=Math.max(0,$('#tabs .active').offsetLeft-100))}
list();
function openBox(html){$('nav').classList.remove('open');inside.innerHTML=html;if(!box.open)box.showModal();box.scrollTop=0}
box.onclose=()=>inside.replaceChildren();box.onclick=e=>{if(e.target===box)box.close()};
const cycles=[
[['Приёмка','Погрузчик подходит к зоне приёмки. Для подбора техники нужны габариты палеты и высота подхвата.'],['Перевозка','Маршрут проходит между стеллажами. Выбор модели зависит от ширины проходов и радиуса поворота.'],['Подъём','Палета поднимается на заданный ярус. Проверяем допустимый вес груза на максимальной высоте.']],
[['Захват','Для детали выбирают форму захвата и усилие удержания.'],['Перенос','Траекторию движения проверяют по рабочей зоне манипулятора.'],['Установка','На образцах измеряют точность и время одного цикла.']],
[['Маршрут','По плану холла определяют зоны прохода и места разворотов.'],['Уборка','Под покрытие подбирают щётки и режим подачи воды.'],['Обслуживание','Для следующей смены планируют зарядку, слив воды и очистку щёток.']],
[['План','На плане помещения отмечаем проходы и посадочные места.'],['Материалы','Согласуем образцы шпона, обивки и цвет фурнитуры.'],['Комплектация','Подбираем размеры стола, кресла и точки подключения техники.']]];
function scene(i,k){$('#focus').style.backgroundPosition=['35% 20%','50% 50%','65% 80%'][k];$('#focus').style.backgroundSize=['110%','126%','145%'][k];$('#caption').textContent=cycles[i][k][1];document.querySelectorAll('.modes button').forEach((el,j)=>el.classList.toggle('selected',j===k))}
function show(i){let [tag,name,text,use,info,check]=products[i];openBox('<div class="eyebrow">'+tag+' / BERGER GLOBAL EXPO</div><h2>'+name+'</h2><div id="focus" class="photo p'+i+'"></div><div class="modes">'+cycles[i].map((a,j)=>'<button onclick="scene('+i+','+j+')">'+a[0]+'</button>').join('')+'</div><p id="caption"></p><h3>Что проверить при выборе</h3><p>'+check+'</p><h3>Что нужно для подбора</h3><p>'+info+'</p><button class="wine" onclick="ask(products['+i+'][1])">Запросить подбор</button>');scene(i,0)}
function compare(a=0,b=2){openBox('<h2>Сравнение решений</h2><div class="compare">'+[a,b].map((i,n)=>'<div><select aria-label="Направление '+(n+1)+'" onchange="compare('+(n?a+',+this.value':'+this.value,'+b)+')">'+products.map((p,j)=>'<option value="'+j+'" '+(i===j?'selected':j===(n?a:b)?'disabled':'')+'>'+p[0]+'</option>').join('')+'</select><div class="photo p'+i+'"></div><h3>'+products[i][1]+'</h3><p>'+products[i][2]+'</p><b>Для подбора</b><p>'+products[i][4]+'</p><button class="wine" onclick="show('+i+')">Подробнее</button></div>').join('')+'</div>')}
function ask(topic='',details=''){openBox('<div class="eyebrow">BERGER GLOBAL</div><h2>Заявка на консультацию</h2><form><label>Что вас интересует?<input required name="topic" placeholder="Например, робот для склада"></label><label>Объект и задача<textarea name="details" placeholder="Город, параметры объекта, количество и сроки"></textarea></label><div class="pair"><label>Ваше имя<input autocomplete="name" required name="person"></label><label>Телефон или почта<input required name="contact"></label></div><button class="wine">Подготовить письмо</button><button type="button" class="plain" id="copy">Скопировать заявку для Telegram</button><div id="status" aria-live="polite">Письмо откроется в вашей почте. Подтвердите отправку или напишите нам в <a class="plain" href="https://t.me/Neonila001" target="_blank">Telegram</a>.</div></form>');let f=$('form');f.elements.topic.value=topic;f.elements.details.value=details;let body=()=>Array.from(new FormData(f).values()).join('\n');f.onsubmit=e=>{e.preventDefault();location.href='mailto:berger_group@bk.ru?subject='+encodeURIComponent('BERGER GLOBAL • '+f.elements.topic.value)+'&body='+encodeURIComponent(body())};$('#copy').onclick=async()=>{if(!f.reportValidity())return;try{await navigator.clipboard.writeText(body());$('#copy').textContent='Заявка скопирована'}catch{$('#status').innerHTML='<textarea readonly></textarea>';$('#status textarea').value=body();$('#status textarea').select()}}}
function picker(){
 openBox('<div class="eyebrow">Центр закупок</div><h2>Подбор по задаче</h2><label>Что вы хотите сделать?<textarea id="task" placeholder="Например, перемещать палеты на складе"></textarea></label><div class="modes">'+['Склад','Завод','Отель','Офис'].map((t,i)=>'<button onclick="suggest('+i+')">'+t+'</button>').join('')+'</div><button class="wine" onclick="suggest()">Найти решение</button><div id="out" aria-live="polite"></div>')
}
function suggest(i){
 const term=$('#task').value.trim().toLowerCase();
 if(i===undefined)i=[/пал[ле]|склад|погруз|стеллаж|поддон|груз|логист/,/манипул|детал|линия|производ|завод|сборк/,/убор|мыть|клининг|холл|гостиниц|отел|помыть|чистить|клиник/,/кресл|стол|мебел|переговор|офис/].findIndex(x=>x.test(term));
 $('#out').innerHTML=i<0?'<p>Для этой задачи нужен индивидуальный поиск поставщика.</p><button class="plain" id="request">Подготовить запрос</button>':'<h3>'+products[i][1]+'</h3><p>'+products[i][2]+'</p><b>Что стоит указать в заявке</b><p>'+products[i][4]+'</p><div class="modes"><button onclick="show('+i+')">Посмотреть решение</button><button id="request">Подготовить запрос</button></div>';
 $('#request').onclick=()=>ask(i<0?'Индивидуальный подбор':products[i][1],$('#task').value);$('#out').scrollIntoView({block:'nearest'})
}
function supplier(){
 openBox('<div class="eyebrow">Кабинет производителя</div><h2>Карточка товара</h2><form id="maker"><div class="pair"><label>Производитель<input name="brand" required maxlength="80"></label><label>Модель<input name="model" required maxlength="80"></label></div><label>Какую задачу решает продукт?<textarea required name="purpose"></textarea></label><label>Характеристики и комплектация<textarea name="specs"></textarea></label><label>Ссылка на материалы<input type="url" name="url" placeholder="https://"></label><button class="wine">Предпросмотр карточки</button><button type="button" class="plain" id="clear">Удалить черновик</button><span class="caption" id="save">Черновик доступен только в этом браузере. Публикацию согласуем с вами отдельно.</span></form>');
 let f=$('#maker');try{let draft=JSON.parse(localStorage.bergerDraft||'{}');for(let el of f.elements)if(el.name)el.value=draft[el.name]||''}catch{}
 f.oninput=()=>{try{localStorage.bergerDraft=JSON.stringify(Object.fromEntries(new FormData(f)))}catch{$('#save').textContent='Браузер не разрешил сохранение черновика.'}};
 $('#clear').onclick=()=>{f.reset();try{localStorage.removeItem('bergerDraft')}catch{}};
 f.onsubmit=e=>{e.preventDefault();let data=Object.fromEntries(new FormData(f));openBox('<div class="eyebrow">Предпросмотр</div><h2 class="spec"></h2><p class="spec"></p><h3>Характеристики</h3><p id="features" class="spec"></p><div class="modes"><button onclick="supplier()">Редактировать</button><button class="selected" id="proposal">Предложить для размещения</button></div>');$('dialog h2').textContent=data.brand+' · '+data.model;$('dialog p').textContent=data.purpose;$('#features').textContent=[data.specs,data.url].join('\n');$('#proposal').onclick=()=>ask('Размещение '+data.brand+' '+data.model,[data.purpose,data.specs,data.url].join('\n'))}
}

let areas=[['Торговля и поставки','tradeDesk',1],['BERGER AI Studio','creative',3],['Автомобильный дизайн','?direction=ai-automotive',4],['Архитектура и интерьер','?direction=ai-architecture',5],['Инженерные технологии','?direction=engineering',10],['Закупки и тендеры','?direction=tender',11],['Все направления','directions',0]];
$('#links').innerHTML=areas.map(([name,link,id])=>'<a onfocus="lookAt('+id+')" onmouseenter="lookAt('+id+')" href="business.html'+(link[0]=='?'?'':'#')+link+'">'+name+'</a>').join('');
function lookAt(id){$('#look').style.backgroundImage='url(assets/sector-'+id+'.webp)'}lookAt(3);
if(location.hash==='#boothStudio')supplier();
let paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
function motion(toggle=true){if(toggle)paused=!paused;document.body.classList.toggle('paused',paused);let svg=$('.orbit svg');if(paused)svg.pauseAnimations();else svg.unpauseAnimations();let name=paused?'Включить анимацию':'Приостановить анимацию';$('.pause').textContent=paused?'▷':'Ⅱ';$('.pause').setAttribute('aria-label',name);if($('.expoMotion'))$('.expoMotion').textContent=name}
motion(false);
for(let n=0;n<21;n++){let little=document.createElement('i');little.style.cssText='left:'+(92+Math.random()*8)+'%;top:'+(30+Math.random()*25)+'%;animation-delay:-'+Math.random()*4+'s;animation-duration:'+(1.8+Math.random()*3)+'s';$('.spark').append(little)}
const shots=[3,4,5,10,11,1];let frame=0;setInterval(()=>{if(!paused&&!document.hidden&&!box.open&&!$('#group').matches(':hover')&&$('#look').getBoundingClientRect().top<innerHeight&&$('#look').getBoundingClientRect().bottom>0)lookAt(shots[++frame%6])},4200);
const offers=[
 ['Старт',0,['Одна карточка в отраслевом каталоге','Фото, описание и основные характеристики','Запрос консультации по модели']],
 ['Шоурум',4900,['Отдельная страница бренда и до пяти моделей','Видео и сценарии применения оборудования','Обновление материалов раз в месяц','Сводка полученных обращений за месяц']],
 ['Премьер',12900,['Все возможности шоурума и до 15 моделей','Приоритетное место в отраслевой подборке с отметкой о продвижении','Один рассказ о внедрении в месяц по вашим материалам','Помощь в организации онлайн-показа для заинтересованных покупателей']]
];
let plan=0;const rub=n=>n.toLocaleString('ru-RU')+' ₽';
$('.offers').innerHTML=offers.map(([name,price],j)=>'<button onclick="choose('+j+')" aria-pressed="false"><span>'+name+'</span><b>'+(price?rub(price)+' / мес.':'Бесплатно на старте')+'</b></button>').join('');
function total(){
 let [name,cost]=offers[plan],months=+$('#period').value,eng=plan&&$('#translation').checked;
 let full=cost*months+(eng?3000:0);
 $('#sum').textContent=cost?'Итого за '+months+' мес. — '+rub(full):'На этапе запуска — 0 ₽';
 $('#order').textContent=cost?'Запросить условия':'Подать заявку бесплатно';
 $('#order').onclick=()=>ask('Размещение в BERGER GLOBAL • '+name,'Формат «'+name+'». '+(eng?'С английской версией. ':'')+$('#sum').textContent+'\nКомпания и продукция: ');
}
function choose(n){
 plan=n;document.querySelectorAll('.offers button').forEach((el,j)=>el.setAttribute('aria-pressed',j===n));
 $('#benefits').innerHTML='<h3>'+offers[n][0]+'</h3><ul>'+offers[n][2].map(a=>'<li>'+a+'</li>').join('')+'</ul>';$('#terms').hidden=!n;total();
}
$('#period').onchange=total;$('#translation').onchange=total;choose(0);
