import {pairNames, serial} from '../targets.js';

const $=id=>document.getElementById(id);
function element(tag,cls='',text=''){
  const e=document.createElement(tag);
  e.className=cls;
  e.textContent=text;
  return e;
}
const domains=['real','sim'], labels=['实拍','仿真'];
const controls=['method','source','seed','radius','query','result'];
const isProbe=()=>['cnn','linear'].includes($('method').value);
const coord=xy=>'('+xy.map(x=>x.toFixed(2)).join(', ')+')';
// Preserve the side of a threshold even when two decimals would round to it.
const displayError=e=>e.toFixed([20,40].some(r=>e>r && e-r<0.005)?4:2);
const dialog=$('detail');
let catalog=[],seeds=[],shown=[],current=null;
const settings=()=>{
  const trained=isProbe();
  const method=$('method').value,source=trained?$('source').value:'none';
  const selected=trained&&$('seed').value?seeds.indexOf(+$('seed').value):-1;
  return {trained,method,source,selected,radius:+$('radius').value};
};
function evaluate(scene,j,opt){
  const truth=scene.xy[j];
  return domains.map(domain=>{
    const points=scene.pred[[opt.source,opt.method,domain].join('_')][j];
    return (opt.trained?points:[points]).map((xy,i)=>{
      const error=Math.hypot(xy[0]-truth[0],xy[1]-truth[1]);
      return {xy,error,hit:error<=opt.radius,seed:opt.trained?seeds[i]:null};
    }).filter((_,i)=>opt.selected<0||opt.selected===i);
  });
}
function updateLinks(){
  const params=new URLSearchParams();
  if(current)params.set('scene',current.id);
  for(const id of controls){
    if(!isProbe()&&['seed','source'].includes(id))continue;
    const el=$(id),initial=el.options?.[0].value??'';
    if(el.value!==initial)params.set(id,el.value);
  }
  history.replaceState(null,'',location.pathname+(params.size?'?'+params:''));
  $('consistencyLink').href='../一致性/'+(current?'?scene='+encodeURIComponent(current.id):'');
  document.title=(current?'场景 '+serial(current.i)+' · ':'')+'训练探针';
}
function filterScenes(){
  const cfg=settings();
  $('source').hidden=$('seed').hidden=!cfg.trained;
  const tokens=$('query').value.trim().toLowerCase().split(/\s+/);
  shown=catalog.filter(s=>{
    if(!tokens.every(t=>/^\d{3}$/.test(t)?t===serial(s.i):s.search.includes(t)))return false;
    if(!$('result').value)return true;
    const real=s.words.flatMap((_,j)=>evaluate(s,j,cfg)[0]);
    const category=real.every(p=>p.hit)?'all':real.some(p=>p.hit)?'some':'none';
    return category===$('result').value;
  });
  $('count').textContent=shown.length+' / '+catalog.length;
  const rail=document.createDocumentFragment(),select=document.createDocumentFragment();
  for(const s of shown){
    const b=element('button','railEntry');
    b.append(element('span','mono',serial(s.i)),element('span','',pairNames(s).join(' / ')));
    b.title=serial(s.i)+' · '+s.words.join(' / ');
    b.onclick=()=>choose(s);
    rail.append(b);
    select.append(new Option(serial(s.i)+'　'+pairNames(s).join(' / '),s.id));
  }
  $('railList').replaceChildren(rail);
  $('picker').replaceChildren(select);
  $('picker').disabled=!shown.length;
  choose(shown.includes(current)?current:(shown[0]??null));
}
function mark(){
  const bar=$('railList');
  bar.querySelector('[aria-current]')?.removeAttribute('aria-current');
  if(!current)return;
  $('picker').value=current.id;
  const row=bar.children[shown.indexOf(current)];
  row.setAttribute('aria-current','true');
  if(row.offsetTop<bar.scrollTop||row.offsetTop+row.offsetHeight>bar.scrollTop+bar.clientHeight)
    bar.scrollTop=row.offsetTop-(bar.clientHeight-row.offsetHeight)/2;
}
function choose(s){
  if(dialog.open)dialog.close();
  current=s;
  mark();
  updateLinks();
  $('empty').hidden=!!s;
  $('examples').replaceChildren();
  if(!s)return;
  const cfg=settings();
  pairNames(s).forEach((name,j)=>{
    const section=element('section','target');
    const data=evaluate(s,j,cfg);
    const title=element('h2','',name);
    title.append(element('span','translation',s.words[j]));
    title.title='Move the gripper to the '+s.words[j];
    const info=element('div','numbers');
    info.append(title,element('div','origin','真值 '+coord(s.xy[j])+' px'),table(data,section));
    section.setAttribute('aria-label',name);
    section.append(info);
    data.forEach((points,d)=>{
      const fig=element('figure','studyImage');
      const label=name+' · '+labels[d];
      const tile=element('button','tile pointMap');
      tile.setAttribute('aria-label',label+'定位');
      tile.append(...picture(s,j,d,points,cfg.radius));
      tile.onclick=()=>{
        $('detailTitle').textContent=label;
        const frame=element('div','large pointMap');
        frame.append(...picture(s,j,d,points,cfg.radius));
        const values=element('div','coordinates');
        points.forEach(p=>values.append(element('span','',(p.seed?'种子 '+p.seed+'　':'')+coord(p.xy)+'　'+displayError(p.error)+' px')));
        $('detailBody').replaceChildren(frame,values);
        dialog.showModal();
      };
      fig.append(tile,element('figcaption','cap',label));
      section.append(fig);
    });
    $('examples').append(section);
  });
}
// Coordinates denote pixel centers. The SVG spans the pixel edges.
function picture(s,j,d,points,radius){
  const img=new Image();
  img.src='../一致性/data/'+s.id+(d===0?'.jpg':'.png');
  img.alt=labels[d]+' · '+pairNames(s)[j];
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','-0.5 -0.5 640 480');
  svg.setAttribute('aria-hidden','true');
  const ring=(kind,[x,y],r)=>{
    const c=document.createElementNS(svg.namespaceURI,'circle');
    for(const [k,v] of Object.entries({class:kind,cx:x,cy:y,r}))c.setAttribute(k,v);
    svg.append(c);
    return c;
  };
  ring('band shade',s.xy[j],radius);
  ring('band',s.xy[j],radius);
  ring('center shade',s.xy[j],10);
  ring('center',s.xy[j],10);
  for(const p of points){
    const dot=ring('prediction',p.xy,6.5);
    if(p.seed)dot.dataset.seed=p.seed;
    const title=document.createElementNS(svg.namespaceURI,'title');
    title.textContent=(p.seed?'种子 '+p.seed+'　':'')+coord(p.xy)+'　'+displayError(p.error)+' px';
    dot.append(title);
  }
  return [img,svg];
}
function table(data,section){
  const t=element('table','errors'),head=t.createTHead().insertRow(),body=t.createTBody();
  const many=data[0].length>1;
  const headings=many?['种子','实拍误差','仿真误差']:['坐标','实拍','仿真'];
  headings.forEach(v=>{const th=element('th','',v);th.scope='col';head.append(th)});
  const addRow=(name,values)=>{
    const row=body.insertRow();
    const h=element('th','',String(name));h.scope='row';row.append(h);
    for(const val of values)row.insertCell().textContent=val;
    return row;
  };
  if(many){
    headings.slice(1).forEach((_,d)=>head.cells[d+1].append(element('span','unit',' / px')));
    data[0].forEach((p,i)=>{
      const row=addRow(p.seed,data.map(ds=>displayError(ds[i].error)));
      row.cells[1].title=coord(p.xy);
      row.cells[2].title=coord(data[1][i].xy);
      row.onpointerenter=()=>{
        for(const dot of section.querySelectorAll('.prediction'))dot.classList.toggle('faded',+dot.dataset.seed!==p.seed);
      };
      row.onpointerleave=()=>{
        for(const dot of section.querySelectorAll('.faded'))dot.classList.remove('faded');
      };
    });
  }else{
    for(const [i,label] of ['x / px','y / px'].entries())addRow(label,data.map(ds=>ds[0].xy[i].toFixed(2)));
    addRow('误差 / px',data.map(ds=>displayError(ds[0].error)));
  }
  const footer=t.createTFoot().insertRow();
  footer.append(element('th','',many?'命中':'结果'));
  for(const ds of data)footer.insertCell().textContent=many?ds.filter(p=>p.hit).length+' / '+ds.length:(ds[0].hit?'命中':'未中');
  return t;
}
function restore(){
  const params=new URLSearchParams(location.search);
  for(const id of controls){
    const el=$(id),v=params.get(id)??'';
    if(!el.options||[...el.options].some(opt=>opt.value===v))el.value=v;
    else el.selectedIndex=0;
  }
  current=catalog.find(s=>s.id===params.get('scene'));
  filterScenes();
}
async function init(){
  const response=await fetch('points.json?v=1');
  if(!response.ok)throw Error(response.statusText);
  const data=await response.json();
  seeds=data.seeds;
  catalog=data.scenes;
  catalog.forEach((s,i)=>{
    s.i=i;s.search=[serial(i),s.id,...s.words,...pairNames(s)].join(' ').toLowerCase();
  });
  for(const seed of seeds)$('seed').add(new Option('种子 '+seed,String(seed)));
  for(const id of controls)$(id).addEventListener(id==='query'?'input':'change',filterScenes);
  $('picker').onchange=()=>choose(shown[$('picker').selectedIndex]);
  $('reset').onclick=()=>{$('query').value='';$('result').value='';filterScenes()};
  $('close').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
  });
  window.addEventListener('keydown',e=>{
    if(dialog.open||!current||e.altKey||e.ctrlKey||e.metaKey||['INPUT','SELECT'].includes(e.target.tagName))return;
    const step={ArrowLeft:-1,ArrowRight:1}[e.key];
    if(!step)return;
    const next=shown[shown.indexOf(current)+step];
    if(next){e.preventDefault();choose(next)}
  });
  window.addEventListener('popstate',restore);
  $('main').hidden=false;
  $('status').hidden=true;
  restore();
}
init().catch(err=>{
  $('main').hidden=true;$('status').hidden=false;
  $('status').textContent='场景加载失败，请刷新页面。';console.error(err);
});
