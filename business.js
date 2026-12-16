// Loaded before the main script. initBusiness connects these views to its data model.
function initBusiness(){
  Object.assign(DICT,{
    expenses:['Расходы на товар','Тауар шығыны','Cost of goods'],
    profit:['Валовая прибыль','Жалпы пайда','Gross profit'],
    margin:['Маржа','Маржа','Margin'],
    target:['Цель по выручке, ₸','Түсім мақсаты, ₸','Revenue target, ₸'],
    forecastValue:['Прогноз выручки','Түсім болжамы','Revenue forecast'],
    forecastMethod:['Линейный тренд с поправкой на три последних периода','Соңғы үш кезеңге түзетілген сызықтық тренд','Linear trend adjusted to the last three periods'],
    costHelp:['Для расчёта прибыли добавьте Unit cost для каждой строки.','Пайданы есептеу үшін әр жолға Unit cost қосыңыз.','Include Unit cost on every row to calculate profit.'],
    customerTypes:['Сегменты покупателей','Клиент сегменттері','Customer segments'],
    orderBands:['Заказов на клиента','Клиентке шаққандағы тапсырыс','Orders per customer'],
    widgets:['Виджеты','Виджеттер','Widgets'],
    geography:['Карта продаж','Сатылым картасы','Sales map'],
    plan:['План и прогноз','Жоспар мен болжам','Plan and forecast'],
    analysisAI:['Получить рекомендации','Ұсыныстар алу','Get recommendations'],
    requestAI:['Найди риск и точку роста. Предложи два действия с измеримыми целями.','Тәуекел мен өсу мүмкіндігін анықтап, өлшенетін екі әрекет ұсын.','Identify a risk and growth opportunity. Suggest two measurable actions.'],
    aiConsent:['DeepSeek получит вопрос и сводку по выборке, включая названия товаров и регионов.','DeepSeek сұрақты және тауарлар мен аймақтар атаулары бар жиынтықты алады.','DeepSeek receives your question and filtered aggregates including product and region names.'],
    offlineAI:['DeepSeek недоступен. Ответ локального помощника ниже.','DeepSeek қолжетімсіз. Төменде жергілікті жауап.','DeepSeek unavailable. Showing a local answer below.'],
    localAI:['Локальный анализ','Жергілікті талдау','Local analysis'],
    recommendation:['Проверьте запас лидера продаж','Ең көп сатылатын тауар қорын тексеріңіз','Check inventory for your bestseller'],
    lossAlert:['Продажи ниже себестоимости. Проверьте скидки и закупочные цены.','Сату өзіндік құннан төмен. Жеңілдіктер мен сатып алу бағасын тексеріңіз.','Sales are below cost. Review discounts and purchase prices.'],
    declineAlert:['Прогноз ниже последнего периода на {gap}. Сравните каналы перед новой закупкой.','Болжам соңғы кезеңнен {gap} төмен. Сатып алмас бұрын арналарды салыстырыңыз.','The forecast is {gap} below the last period. Compare channels before restocking.'],
    repeatAlert:['Покупателей с одним заказом — {count}. Проверьте эффект повторного предложения через месяц.','Бір тапсырысы бар сатып алушылар — {count}. Бір айдан кейін қайталама ұсыныстың әсерін тексеріңіз.','{count} customers ordered once. Try a follow-up offer and check repeat sales in one month.'],
    mix:['Доля выручки','Түсім үлесі','Revenue share'],
    overview:['Сводка','Жиынтық','Summary'],
    trendWidget:['Динамика','Динамика','Trend'],
    monthUnit:['месяц','ай','month'],
    dayUnit:['день','күн','day']
  });
  $('aiMode').innerHTML='<label><input type="checkbox" id="deep"> DeepSeek · <span data-i18n="aiConsent"></span></label>';
  $('excelBtn').onclick=exportWorkbook;
  $('earth').onpointermove=event=>{
    if(still||event.pointerType!=='mouse') return;
    const rect=$('earth').getBoundingClientRect();
    const dx=(event.clientX-rect.left)/rect.width-.5;
    const dy=(event.clientY-rect.top)/rect.height-.5;
    $('earth').style.transform=`perspective(900px) rotateY(${dx*12}deg) rotateX(${-dy*12}deg)`;
  };
  $('earth').onpointerleave=()=>$('earth').style.transform='';
}

function renderTicker(){
  const demo=makeDemo();
  const totals=stats(demo);
  const months=seriesOf(demo).pts.map(({t})=>stats({rows:demo.rows.filter(row=>{
    const date=new Date(row.t);
    return date.getMonth()===t.getMonth()&&date.getFullYear()===t.getFullYear();
  })}));
  const metrics=[['rev','kpi.revenue'],['orders','kpi.orders'],['aov','kpi.aov'],['customers','kpi.customers']];
  $('ticker').innerHTML=metrics.map(([key,label],index)=>{
    const values=months.map(month=>month[key]);
    const min=Math.min(...values), span=Math.max(...values)-min||1;
    const points=values.map((value,i)=>`${i*9},${33-(value-min)/span*28}`).join(' ');
    const color=['#67dbff','#9587ff','#58e2bf','#f1b771'][index];
    const value=key==='rev'||key==='aov'?M(totals[key]):N(totals[key]);
    return `<a href="#analysis"><div><small>${L(label)}</small><b>${value}</b></div>
      <svg aria-hidden="true" viewBox="0 0 100 40"><polyline points="${points}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/></svg></a>`;
  }).join('');
}

// Linear least squares slope, anchored to the mean of the latest three points.
// Their mean timestamp is two periods before the point we want to predict.
function projectRevenue(points){
  if(points.length<3) return {forecast:null,slope:null};
  const middle=(points.length-1)/2;
  let covariance=0,variance=0;
  points.forEach(({v},index)=>{
    covariance+=(index-middle)*v;
    variance+=(index-middle)**2;
  });
  const slope=covariance/variance;
  const recent=points.slice(-3).reduce((sum,point)=>sum+point.v,0)/3;
  return {forecast:Math.max(0,recent+2*slope),slope};
}

function businessStats(data){
  const totals=stats(data);
  const hasCost=data.rows.every(row=>Number.isFinite(row.unitCost));
  const expenses=hasCost?data.rows.reduce((sum,row)=>sum+row.unitCost*row.qty,0):null;
  const profit=hasCost?totals.rev-expenses:null;
  const series=seriesOf(data);
  const {forecast}=projectRevenue(series.pts);
  const segments=[1,2,5].map((min,i)=>{
    const max=[1,4,Infinity][i];
    const members=group(data,'customer').filter(c=>c.name!=='—'&&c.orders>=min&&c.orders<=max);
    return {band:['1','2–4','5+'][i],customers:members.length,revenue:members.reduce((sum,c)=>sum+c.rev,0)};
  });
  return {expenses,profit,forecast,segments,period:series.mode};
}

function salesMap(data){
  const cities=[
    [76.9,43.24],[71.43,51.13],[69.59,42.32],[73.1,49.8],[57.17,50.28]
  ];
  const regions=group(data,'region');
  const mapped=[];
  const pins=regions.map((region,index)=>{
    const city=DEMO.regions.findIndex(([names])=>names.some(n=>n.toLowerCase()===region.name.toLowerCase()));
    if(city<0) return '';
    mapped.push(esc(region.name));
    const [lon,lat]=cities[city];
    const size=14+14*Math.sqrt(region.rev/(regions[0].rev||1));
    const label=esc(region.name+' · '+M(region.rev));
    return `<button type="button" data-city="${index}" aria-label="${label}" title="${label}"
      style="left:${(lon-46)/43*100}%;top:${(56-lat)/16*100}%;width:${size}px;height:${size}px"></button>`;
  }).join('');
  return pins?`<div class="map">${pins}</div><small id="pinInfo">${mapped.join(' · ')}</small>`:'';
}

let reportData=null;
function renderBusiness(data){
  reportData=data;
  const host=$('business');
  host.replaceChildren();
  $('excelBtn').disabled=!data;
  if(!data) return;
  const totals=stats(data);
  const {expenses,profit,forecast,segments,period}=businessStats(data);
  const leader=group(data,'product')[0];
  const target=Number(store.get('salesTarget'))||Math.max(1,Math.ceil(stats(DS).rev*1.1/1000)*1000);
  const metric=(label,value)=>`<div><small>${L(label)}</small><b>${value}</b></div>`;
  const map=salesMap(data);
  const latest=seriesOf(data).pts.at(-1).v;
  let advice='';
  if(profit!=null&&profit<0) advice=L('lossAlert');
  else if(forecast!=null&&forecast<latest) advice=L('declineAlert',{gap:M(latest-forecast)});
  else if(segments[0].customers) advice=L('repeatAlert',{count:N(segments[0].customers)});
  const widgets=['profit','plan','customerTypes','geography','trendWidget','ch.heat','ch.category','ch.channel','ch.region','ch.products'];
  host.innerHTML=`<details class="wide tools"><summary>${L('widgets')}</summary>
    ${widgets.map((key,i)=>i===3&&!map?'':`<label><input type="checkbox" data-widget="${i}" ${store.get('widget.'+key)==='off'?'':'checked'}> ${L(key)}</label>`).join(' ')}
    </details>
    <article data-panel class="card wide"><div class="metrics">
      ${metric('expenses',expenses==null?'—':M(expenses))}
      ${metric('profit',profit==null?'—':M(profit))}
      ${metric('margin',profit==null||!totals.rev?'—':P(profit/totals.rev))}
    </div>${profit==null?`<small>${L('costHelp')}</small>`:''}</article>
    <article data-panel class="card"><h3>${L('plan')}</h3>
      <label>${L('target')} <input id="goalValue" type="number" min="1" step="any" value="${target}"></label>
      <b id="goalPercent"></b><progress id="goalBar" aria-label="${L('target')}"></progress>
      <div class="metrics">${metric('forecastValue',forecast==null?'—':M(forecast)+' / '+L(period+'Unit'))}</div>
      <small>${L('forecastMethod')}</small></article>
    <article data-panel class="card"><h3>${L('customerTypes')}</h3>
      <table><thead><tr><th>${L('orderBands')}</th><th>${L('kpi.customers')}</th><th>${L('kpi.revenue')}</th></tr></thead>
      <tbody>${segments.map(s=>`<tr><td>${s.band}</td><td>${N(s.customers)}</td><td>${M(s.revenue)}</td></tr>`).join('')}</tbody></table></article>
    <article data-panel class="card" ${map?'':'hidden'}><h3>${L('geography')}</h3>${map}</article>
    <article class="card"><h3>${L('localAI')}</h3>
      <p>${L('recommendation')} · <strong>${esc(leader.name)}</strong></p>
      <p>${L('mix')} · ${totals.rev?P(leader.rev/totals.rev):'—'}</p>
      <p>${advice}</p>
      <button class="btn sm" id="recommend">DeepSeek · ${L('analysisAI')}</button>
      <p><small>${L('aiConsent')}</small></p>
    </article>`;
  const cards=[...host.querySelectorAll('article[data-panel]'),document.querySelector('.trendCard'),...document.querySelectorAll('.dash>.card')];
  host.querySelectorAll('[data-widget]').forEach(input=>{
    const index=Number(input.dataset.widget);
    const sync=()=>{ cards[index].hidden=!input.checked };
    sync();
    input.onchange=()=>{
      sync();
      store.set('widget.'+widgets[index],input.checked?'on':'off');
      refreshCharts($('analysis'),false);
    };
  });
  const updateTarget=event=>{
    const goal=$('goalValue').valueAsNumber;
    const valid=goal>=1&&Number.isFinite(goal);
    $('goalPercent').textContent=valid?P(totals.rev/goal):'—';
    $('goalBar').value=valid?Math.min(1,totals.rev/goal):0;
    if(event&&valid) store.set('salesTarget',goal);
  };
  updateTarget();
  $('goalValue').oninput=updateTarget;
  host.querySelectorAll('[data-city]').forEach(pin=>{
    pin.onfocus=pin.onmouseenter=()=>$('pinInfo').textContent=pin.title;
    pin.onclick=()=>pickDim('region')({label:group(data,'region')[pin.dataset.city].name});
  });
  $('recommend').onclick=()=>{
    $('deep').checked=true;
    askAI({text:L('requestAI')});
  };
}

function useDeepSeek(){return $('deep').checked}
async function requestInsight(input){
  if(!reportData) throw new Error('Empty selection');
  const data=reportData;
  const {rev,orders,customers,aov,units}=stats(data);
  const top=key=>group(data,key).slice(0,5).map(({name,rev})=>[name.slice(0,60),Math.round(rev)]);
  const summary={rev,orders,customers,aov,units,...businessStats(data),currency:'KZT',
    target:$('goalValue').valueAsNumber,products:top('product'),regions:top('region'),
    channels:top('channel'),recentRevenue:seriesOf(data).pts.slice(-12).map(p=>p.v)};
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),22000);
  try{
    const response=await fetch(new URL('insights',FEEDBACK_URL),{
      method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
      body:JSON.stringify({lang,question:input.text||L('chip.'+input.chip),summary})
    });
    if(!response.ok) throw new Error('DeepSeek unavailable');
    const {answer}=await response.json();
    if(typeof answer!=='string'||!answer.trim()) throw new Error('Empty response');
    return 'DeepSeek · '+answer;
  }finally{clearTimeout(timeout)}
}
