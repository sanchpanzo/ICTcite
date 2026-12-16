// A small Open XML workbook. Imported text stays in inline string cells, even
// if a product name starts with a formula character.
function exportWorkbook(){
  const data=reportData;
  if(!data) return;
  const totals=stats(data);
  const metrics=businessStats(data);
  const summary=[
    [L('brand'),dsName(DS)], [L('overview'),filtersText()],
    [L('kpi.revenue'),totals.rev],[L('kpi.orders'),totals.orders],
    [L('kpi.customers'),totals.customers],[L('kpi.aov'),totals.aov],
    [L('expenses'),metrics.expenses],[L('profit'),metrics.profit],
    [L('target'),$('goalValue').valueAsNumber],
    [L('forecastValue')+' / '+L(metrics.period+'Unit'),metrics.forecast]
  ];
  const breakdown=key=>[
    [L('overview'),L('kpi.revenue'),L('kpi.orders'),L('kpi.units')],
    ...group(data,key).map(item=>[item.name,item.rev,item.orders,item.units])
  ];
  const segments=[
    [L('orderBands'),L('kpi.customers'),L('kpi.revenue')],
    ...metrics.segments.map(s=>[s.band,s.customers,s.revenue])
  ];
  const sales=[REQUIRED.concat('Unit cost'),...data.rows.map(row=>[
    new Date(row.t).toLocaleDateString('sv-SE'),row.product,row.category,row.region,row.channel,
    row.qty,row.price,row.customer,row.order,row.unitCost
  ])];
  const sheets={Sales:sales,Summary:summary,Products:breakdown('product'),Regions:breakdown('region'),Segments:segments};
  const zip={};
  const add=(name,xml)=>zip[name]=fflate.strToU8(xml);
  const doc='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const rels='http://schemas.openxmlformats.org/package/2006/relationships';
  const spreadsheet='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  const type='application/vnd.openxmlformats-officedocument.spreadsheetml';
  const names=Object.keys(sheets);
  add('[Content_Types].xml',`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
    <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
    <Default Extension="xml" ContentType="application/xml"/>
    <Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/>
    ${names.map(name=>`<Override PartName="/xl/worksheets/${name}.xml" ContentType="${type}.worksheet+xml"/>`).join('')}
    </Types>`);
  add('_rels/.rels',`<Relationships xmlns="${rels}"><Relationship Id="book" Type="${doc}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  add('xl/workbook.xml',`<workbook xmlns="${spreadsheet}" xmlns:r="${doc}"><sheets>
    ${names.map((name,i)=>`<sheet name="${name}" sheetId="${i+1}" r:id="${name}"/>`).join('')}
    </sheets></workbook>`);
  add('xl/_rels/workbook.xml.rels',`<Relationships xmlns="${rels}">
    ${names.map(name=>`<Relationship Id="${name}" Type="${doc}/worksheet" Target="worksheets/${name}.xml"/>`).join('')}
    </Relationships>`);
  const column=i=>String.fromCharCode(65+i);
  function cell(value,i,j){
    const ref=column(j)+(i+1);
    if(Number.isFinite(value)) return `<c r="${ref}"><v>${value}</v></c>`;
    const text=typeof value==='string'?esc(value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'')):'';
    return `<c r="${ref}" t="inlineStr"><is><t>${text}</t></is></c>`;
  }
  for(const [name,rows] of Object.entries(sheets)){
    add('xl/worksheets/'+name+'.xml',`<worksheet xmlns="${spreadsheet}">
      <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews>
      <cols><col min="1" max="${rows[0].length}" width="${name==='Summary'?42:24}" customWidth="1"/></cols>
      <sheetData>${rows.map((row,i)=>`<row r="${i+1}">${row.map((v,j)=>cell(v,i,j)).join('')}</row>`).join('')}</sheetData>
      <autoFilter ref="A1:${column(rows[0].length-1)}${rows.length}"/></worksheet>`);
  }
  const blob=new Blob([fflate.zipSync(zip,{level:2})],{type:type+'.sheet'});
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);
  link.download='Sales-Orbit.xlsx';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
