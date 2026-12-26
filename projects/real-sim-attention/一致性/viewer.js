const $ = id => document.getElementById(id);
const all = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const elem = (tag, cls, text) => {
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(text!=null)e.textContent=text;
  return e;
};
const blocks = [4,8,12,16,20,24];
const cn = {
  "banana":"香蕉","bleach bottle":"漂白剂瓶","blue coffee can":"咖啡罐","bowl":"碗",
  "cracker box":"饼干盒","foam brick":"泡沫砖","gelatin box":"果冻盒","mug":"马克杯",
  "pitcher":"水壶","potted meat can":"午餐肉罐头","power drill":"电钻","pudding box":"布丁盒",
  "scissors":"剪刀","spring clamp":"弹簧夹","sugar box":"糖盒","tomato soup can":"番茄汤罐",
  "tuna fish can":"金枪鱼罐头","wooden block":"木块","yellow mustard bottle":"芥末瓶"
};
const pairNames = s => s.words.map(w=>cn[w] || w);
const serial = i => String(i+1).padStart(3,'0');
const score = (x,d=4)=>x==null?'—':x.toFixed(d);
const percent = x=>(x*100).toFixed(3)+'%';
const options = (select, list)=>list.forEach(([v,k])=>select.add(new Option(k,v)));
let catalog=[], matches=[], current, data=null, selection, pending, version=0, currentCell=0;
let layer=-1, head=-1;
const list=$('list'), matrix=$('matrix'), dialog=$('detail'), detail=$('detailBody');
const domains=['实拍','仿真'];
const formula=['Real–Sim','Real–Mask','Sim–Mask','换词差图'];
const titles=['A','B','A − B'];
const mapping = ['实拍 A','实拍 B','仿真 A','仿真 B'];
const hc = i=>'L'+blocks[Math.floor(i/8)]+' · H'+(i%8);
const modeName = ()=>layer<0?'48 头平均':head<0?'L'+blocks[layer]+' 层内平均':hc(layer*8+head);
const fields=['query','batch','sub','cam','object','min','max','rangeMetric','sort'];
const normalize=x=>String(x).toLowerCase().trim();
const atPoint=([x,y])=>Math.floor((x+.5)/40)+16*Math.floor((y+.5)/40);
const panel=(l,h)=>l<0?48:h<0?49+l:l*8+h;
const panelIndex=()=>panel(layer,head);
const listIndex=()=>panel(+$('listLayer').value,+$('listHead').value);
const meanFor=ix=>formula.map((_,j)=>matches.length?matches.reduce((sum,s)=>sum+s.scores[ix][j],0)/matches.length:null);
const opts=formula.map((label,j)=>[j,label]);
options($('rangeMetric'),opts);
options($('listLayer'),blocks.map((b,i)=>[i,'第 '+b+' 层']));
options($('listHead'),Array.from({length:8},(_,i)=>[i,'H'+i]));
function fold(active) {
  $('filters').hidden=!active;
  $('toggle').setAttribute('aria-expanded',String(active));
}
$('toggle').onclick=()=>fold($('filters').hidden);
$('filters').onsubmit=e=>e.preventDefault();
function urlFor(scene,chosenLayer,chosenHead){
  const p=new URLSearchParams();
  if(scene)p.set('scene',scene.id);
  if(chosenLayer>=0)p.set('layer',blocks[chosenLayer]);
  if(chosenHead>=0 && chosenLayer>=0)p.set('head',chosenHead);
  if(scene&&listIndex()!==panel(chosenLayer,chosenHead))p.set('base',listIndex());
  if($('overlay').checked)p.set('overlay','1');
  if($('scoreSwitch').getAttribute('aria-pressed')==='true')p.set('view','3');
  else if($('gallery').value!=='2')p.set('view',$('gallery').value);
  for(const field of fields){
    const value=$(field).value;
    if(value && !(field==='rangeMetric'&&value==='0'))p.set(field,value);
  }
  return location.pathname+(p.size?'?'+p:'');
}
function updateURL(){
  history.replaceState(history.state,'',urlFor(current,layer,head));
}
function markSelected(){
  const idx=matches.indexOf(current);
  $('prev').disabled=idx<=0;
  $('next').disabled=idx<0||idx>=matches.length-1;
  $('position').textContent=(idx+1)+' / '+matches.length;
  const bar=$('railList');
  if(bar._matches!==matches){
    const frag=document.createDocumentFragment();
    for(const s of matches){
      const b=elem('button','railEntry');
      b.append(elem('span','mono',serial(s.i)),elem('span','',pairNames(s).join(' / ')));
      b.title=serial(s.i)+' · '+s.words.join(' / ');
      b.onclick=()=>choose(s,true);
      frag.append(b);
    }
    bar.replaceChildren(frag);bar._matches=matches;
  }
  bar.querySelector('[aria-current]')?.removeAttribute('aria-current');
  bar.children[idx]?.setAttribute('aria-current','true');
  scrollRail();
}
function scrollRail(){
  const bar=$('railList'),row=bar.querySelector('[aria-current]');
  if(!row||!bar.clientHeight)return;
  const top=row.offsetTop;
  if(top<bar.scrollTop||top+row.offsetHeight>bar.scrollTop+bar.clientHeight)
    bar.scrollTop=top-(bar.clientHeight-row.offsetHeight)/2;
}
$('collapse').onclick=()=>{
  const hidden=$('main').classList.toggle('collapsed');
  $('collapse').setAttribute('aria-expanded',String(!hidden));
  $('collapse').setAttribute('aria-label',hidden?'展开场景栏':'收起场景栏');
  scrollRail();
};
function filter(){
  const f=Object.fromEntries(fields.map(k=>[k,$(k).value]));
  const words=normalize(f.query).split(/\s+/);
  const ix=listIndex();
  matches=catalog.filter(s=>{
    const value=s.scores[ix][+f.rangeMetric];
    return words.every(w=>/^\d{3}$/.test(w)?serial(s.i)===w:s.search.includes(w)) &&
      (!f.batch||s.split===+f.batch)&&(!f.cam||s.cam===+f.cam)&&(!f.sub||s.sub===+f.sub)&&
      (!f.object||s.words.includes(f.object))&&
      (f.min===''||value>=Number(f.min))&&(f.max===''||value<=Number(f.max));
  });
  if(f.sort){
    const get=s=>f.sort[0]==='n'?s.i:s.scores[ix][+f.sort[0]];
    matches.sort((a,b)=>(get(a)-get(b))*(f.sort[1]==='-'?-1:1));
  }
  for(const b of all('button[data-sort]')){
    if((f.sort[0]||'n')===b.dataset.sort)b.parentElement.setAttribute('aria-sort',f.sort[1]==='-'?'descending':'ascending');
    else b.parentElement.removeAttribute('aria-sort');
  }
  $('count').textContent=matches.length+' / '+catalog.length;
  $('toggle').classList.toggle('active',!!(f.batch||f.cam||f.sub||f.object||f.min||f.max));
  $('layers').disabled=!matches.length;
  $('aggregate').hidden=!matches.length;
  $('aggregateLabel').textContent=matches.length+' 景均值';
  const means=meanFor(ix);
  all('td',$('aggregate')).forEach((td,j)=>{td.textContent=score(means[j]);td.setAttribute('aria-label',matches.length+' 景均值 '+td.textContent)});
  $('listStatus').textContent='没有匹配的场景';
  $('listStatus').hidden=!!matches.length;
}
function overview(focusId){
  pending?.abort();version++;current=null;data=null;
  $('main').hidden=true;$('overview').hidden=false;
  document.title='一致性';
  layer=+$('listLayer').value;head=+$('listHead').value;
  $('listHead').hidden=layer<0;
  filter();updateURL();
  const ix=panelIndex(),frag=document.createDocumentFragment();
  for(const s of matches){
    const row=elem('tr'),a=elem('a','idx',serial(s.i)),td=elem('td');
    a.href=urlFor(s,layer,head);a.setAttribute('aria-label','查看场景 '+serial(s.i));
    td.append(a);row.append(td);row.id='row-'+s.id;
    const shots=elem('div','shots'),pair=elem('td');
    for(const ext of ['jpg','png']){
      const img=elem('img');img.loading='lazy';img.decoding='async';
      img.alt=ext==='jpg'?'实拍':'仿真';img.src='data/'+s.id+'.'+ext;shots.append(img);
    }
    pair.append(shots);row.append(pair);
    pairNames(s).forEach((name,i)=>{
      const cell=elem('td','name',name);cell.append(elem('span','',s.words[i]));row.append(cell);
    });
    for(const v of s.scores[ix].slice(0,4))row.append(elem('td','',score(v)));
    row.onclick=e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();
      history.replaceState({focus:s.id,scroll:window.scrollY},'',location.href);
      history.pushState({fromList:true},'',a.href);
      choose(s,true);
    };
    frag.append(row);
  }
  list.replaceChildren(frag);
  const active=focusId&&$('row-'+focusId);
  if(active){
    active.setAttribute('aria-current','true');
    const {top,bottom}=active.getBoundingClientRect();
    if(top<90||bottom>innerHeight)active.scrollIntoView({block:'center'});
  }
}
function reset(){
  $('filters').reset();$('query').value='';$('sort').value='';
  overview();
}
$('reset').onclick=reset;
for(const name of fields)$(name).addEventListener('input',()=>overview());
$('listLayer').onchange=()=>{$('listHead').value=-1;overview()};
$('listHead').onchange=()=>overview();
for(const b of all('button[data-sort]'))b.onclick=()=>{
  const k=b.dataset.sort, last=$('sort').value;
  $('sort').value=k==='n'?(last===''?'n-':''):last===k+'-'?k+'+':k+'-';
  overview();
};
function cycle(offset){
  const s=matches[matches.indexOf(current)+offset];
  if(s)choose(s,true);
}
$('prev').onclick=()=>cycle(-1);
$('next').onclick=()=>cycle(1);
$('back').onclick=()=>{
  const focus=current?.id;
  if(history.state?.fromList){history.back();return}
  overview(focus);
};
document.addEventListener('keydown',e=>{
  if(dialog.open||!current)return;
  if(e.key==='Escape'){$('back').click();return}
  if(e.target.closest('input,select,textarea,form')||e.ctrlKey||e.metaKey||e.altKey)return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();cycle(e.key==='ArrowRight'?1:-1);
  }
});

// Each scene stores real A/B, then sim A/B. Retain p before rounding corrections.
function half(x){
  const exp=(x>>10)&31,frac=x&1023;
  return (x&32768?-1:1)*(exp===0?frac*2**-24:(1+frac/1024)*2**(exp-15));
}
function cosine(a,b){
  let dot=0,x=0,y=0;
  for(let i=0;i<a.length;i++){dot+=a[i]*b[i];x+=a[i]**2;y+=b[i]**2}
  return x*y>1e-28?Math.min(1,Math.max(-1,dot/Math.sqrt(x*y))):null;
}
function metrics(p,masks){
  const views=[p[0],p[1],p[0].map((a,i)=>a-p[1][i]),p[2],p[3],p[2].map((a,i)=>a-p[3][i])];
  const byTarget=[0,1,2].map(i=>cosine(views[i],views[i+3]));
  const pairs=[byTarget.slice(0,2),...[0,2].map(d=>masks.map((m,j)=>cosine(p[d+j],m)))];
  const scores=[...pairs.map(a=>(a[0]+a[1])/2),byTarget[2]];
  return {views,byTarget,pairs,scores};
}
function unpack(bytes,images,s){
  if(bytes.byteLength!==77568)throw Error('数据文件不完整');
  const raw=Float64Array.from(new Uint16Array(bytes,0,36864),half);
  const masses=new Float32Array(bytes,73728,192);
  const masks=s.regions.map(cells=>{
    const coverage=new Float64Array(192);
    for(const [i,count] of cells)coverage[i]=count/1600;
    return coverage;
  });
  const parts=[];
  // 0..47 individual heads, 48 overall mean, 49..54 layer means.
  for(let i=0;i<55;i++){
    const first=i<48?i:i===48?0:8*(i-49);
    const num=i<48?1:i===48?48:8;
    const p=[],cached=[],u=[],mass=[];
    for(let j=0;j<4;j++){
      let norm=new Float64Array(192),weights=new Float64Array(192),m=0;
      for(let k=first;k<first+num;k++){
        const ix=j*48+k,vals=raw.subarray(ix*192,(ix+1)*192);
        const sum=vals.reduce((a,b)=>a+b,0);
        for(let a=0;a<192;a++){
          norm[a]+=vals[a]/sum/num;
          weights[a]+=vals[a]*masses[ix]/num;
        }
        m+=masses[ix]/num;
      }
      p.push(norm);u.push(weights);mass.push(m);
      cached.push(num===1?raw.subarray((j*48+i)*192,(j*48+i+1)*192):norm);
    }
    const z=metrics(p,masks);
    if(z.scores.some((q,j)=>q==null||Math.abs(q-s.scores[i][j])>1e-8))
      throw Error('场景与指标不符');
    const expected=s.scores[i];
    if(z.pairs.flat().some((v,k)=>Math.abs(v-expected[k+4])>1e-8))throw Error('目标数据不符');
    z.scores=expected.slice(0,4);
    parts.push({...z,p,cached,u,mass});
  }
  return {parts,images,masks};
}
async function choose(s,top=false){
  $('overview').hidden=true;$('main').hidden=false;
  const generation=++version;
  if(top)window.scrollTo({top:0,behavior:'instant'});
  pending?.abort();pending=new AbortController();
  current=s;data=null;
  markSelected();updateURL();
  $('scene').textContent='场景 '+serial(s.i);
  $('code').textContent=s.id;
  document.title='场景 '+serial(s.i)+' · 一致性';
  $('content').hidden=true;
  $('status').hidden=false;$('status').textContent='正在加载场景…';
  try{
    const prefix='data/'+s.id;
    const images=['.jpg','.png'].map((ext,i)=>{
      const img=new Image();
      img.src=prefix+ext;img.alt=domains[i]+' · '+pairNames(s).join('、');return img;
    });
    const [resp]=await Promise.all([fetch(prefix+'.bin',{signal:pending.signal}),...images.map(im=>im.decode())]);
    if(!resp.ok)throw Error('无法加载场景数据');
    const file=await resp.arrayBuffer();
    if(version!==generation)return;
    data=unpack(file,images,s);
    currentCell=atPoint(s.xy[0]);
    $('content').hidden=false;$('status').hidden=true;
    buildMatrix();render();gallery();
  }catch(e){
    if(generation!==version||e.name==='AbortError')return;
    console.error(e);
    const retry=elem('button','','重试');retry.onclick=()=>choose(s);
    $('content').hidden=true;$('status').hidden=false;
    $('status').replaceChildren('该场景加载失败',retry);
  }
}

const scale=[[13,32,55],[27,67,101],[28,118,141],[54,168,158],[149,209,155],[254,225,114]];
const diverge=[[182,62,29],[232,143,96],[249,214,186],[244,245,242],[163,211,211],[53,148,154],[0,82,103]];
function palette(colors){
  return Array.from({length:513},(_,i)=>{
    const u=(colors.length-1)*i/512,lo=Math.min(colors.length-2,Math.floor(u));
    return colors[lo].map((x,j)=>Math.round(x+(u-lo)*(colors[lo+1][j]-x)));
  });
}
const regular=palette(scale),signed=palette(diverge);
function gradient(colors){return 'linear-gradient(to right,'+colors.map(c=>'rgb('+c.join(',')+')').join(',')+')'}
$('weightRamp').style.background=gradient(scale);
$('diffRamp').style.background=gradient(diverge);
function canvasMap(values,limit,diff,overlay=false){
  const cv=elem('canvas');
  cv.width=16;cv.height=12;
  const ctx=cv.getContext('2d');
  const img=ctx.createImageData(16,12);
  for(let i=0;i<192;i++){
    const v=Math.max(-1,Math.min(1,values[i]/limit));
    const c=diff?signed[Math.round(256+256*v)]:regular[Math.round(512*v)];
    img.data.set(c,4*i);
    img.data[i*4+3]=overlay?Math.round(215*Math.pow(Math.abs(v),.48)):255;
  }
  ctx.putImageData(img,0,0);
  return cv;
}
function spots(el,cell){
  el.style.setProperty('--x',cell%16*6.25+'%');
  el.style.setProperty('--y',Math.floor(cell/16)*100/12+'%');
}
function pixel(event,el){
  const r=el.getBoundingClientRect();
  return Math.max(0,Math.min(11,Math.floor(12*(event.clientY-r.top)/r.height)))*16+
      Math.max(0,Math.min(15,Math.floor(16*(event.clientX-r.left)/r.width)));
}
function inspect(cell){
  currentCell=cell;
  spots(matrix,cell);
  const v=selection.views;
  const items=[elem('b','', '格 '+cell)];
  for(let d=0;d<2;d++){
    const nums=[0,1,2].map(i=>v[d*3+i][cell]);
    items.push(elem('span','',domains[d]+'　A '+percent(nums[0])+'　B '+percent(nums[1])+'　Δ '+(nums[2]>0?'+':'')+percent(nums[2])));
  }
  $('readout').replaceChildren(...items);
}
function buildMatrix(){
  matrix.replaceChildren();
  // DOM follows reading order. On narrow screens domains become columns.
  const captions=['输入图', 'A · '+current.words[0], 'B · '+current.words[1], 'A − B'];
  const cells=[elem('div','corner')];
  captions.forEach((caption,k)=>{
    const cap=elem('div','cap'+(k===0?' input':''),caption);
    if(k===1||k===2)cap.title='Move the gripper to the '+current.words[k-1];
    cap.style.setProperty('--r',String(k===0?1:2*k+1));
    cells.push(cap);
  });
  for(let d=0;d<2;d++){
    cells.push(elem('div','domain '+(d?'sim':'real'),domains[d]));
    for(let k=0;k<4;k++){
      const tile=elem('button','tile');tile.type='button';
      tile.dataset.dom=d;tile.dataset.col=k;
      tile.style.setProperty('--r',String(2*k+2));tile.style.setProperty('--c',String(d+1));
      tile.setAttribute('aria-label','放大'+domains[d]+' '+captions[k]);
      tile.addEventListener('pointermove',e=>{
        if(e.pointerType==='touch'||!data)return;
        matrix.classList.add('tracking');inspect(pixel(e,tile));
      });
      tile.onclick=e=>{if(e.detail>0)inspect(pixel(e,tile));openImage(d,k)};
      cells.push(tile);
    }
  }
  matrix.append(...cells);matrix.classList.remove('tracking');
  matrix.onpointerleave=()=>matrix.classList.remove('tracking');
}
function drawFrame(tile,d,k){
  tile.replaceChildren();
  const mix=$('overlay').checked;
  if(k===0||mix)tile.append(data.images[d].cloneNode());
  if(k>0)tile.append(canvasMap(selection.views[d*3+k-1],k===3?selection.diffMax:selection.ampMax,k===3,mix));
}
function render(){
  if(!data)return;
  const ix=panelIndex();
  selection=data.parts[ix];
  const z=selection;
  z.ampMax=Math.max(...z.p.map(a=>Math.max(...a)));
  z.diffMax=Math.max(1e-9,...[2,5].map(i=>Math.max(...z.views[i].map(Math.abs))));
  $('layer').value=layer;$('head').value=head;
  $('head').hidden=$('toMean').hidden=layer<0;
  $('maxP').textContent=percent(z.ampMax);
  $('neg').textContent='B −'+percent(z.diffMax);$('pos').textContent='+'+percent(z.diffMax)+' A';
  for(const tile of all('.tile',matrix))drawFrame(tile,+tile.dataset.dom,+tile.dataset.col);
  inspect(currentCell);
  showMeasurements(z,ix);
  all('[data-pick]').forEach(e=>{
    const on=Number(e.dataset.pick)===ix;
    e.setAttribute('aria-pressed',String(on));
    e.closest('tr')?.classList.toggle('active',on);
  });
  updateURL();
}
function pick(index,scroll=false){
  if(index===48){layer=-1;head=-1}
  else if(index>=49){layer=index-49;head=-1}
  else{layer=Math.floor(index/8);head=index%8}
  render();
  if(scroll)window.scrollTo({top:0,behavior:'instant'});
}
options($('layer'),blocks.map((b,i)=>[i,'第 '+b+' 层']));
options($('head'),Array.from({length:8},(_,i)=>[i,'H'+i]));
$('layer').onchange=()=>{layer=+$('layer').value;if(layer<0)head=-1;render()};
$('head').onchange=()=>{head=+$('head').value;render()};
$('toMean').onclick=()=>pick(48);
$('overlay').onchange=render;
function pickButton(i,label,cls){
  const b=elem('button',cls,label);
  b.dataset.pick=i;b.setAttribute('aria-pressed',String(i===panelIndex()));
  b.onclick=()=>pick(i,true);
  return b;
}
function makeTable(headers){
  const t=elem('table','dataTable'),h=t.createTHead().insertRow();
  headers.forEach(x=>h.append(elem('th','',x)));
  t.createTBody();return t;
}
function gallery(){
  if(!data)return;
  const metric=$('scoreSwitch').getAttribute('aria-pressed')==='true'?3:Number($('gallery').value);
  $('scoreSwitch').textContent=metric===3?'逐头热图':'逐头分数';
  $('gallery').hidden=$('zoom').hidden=metric===3;
  const grid=$('galleryGrid'),table=$('scoreTable');
  grid.hidden=$('gridLabel').hidden=metric===3;table.hidden=metric!==3;
  $('gridLabel').lastElementChild.textContent=['A 余弦','B 余弦','差图余弦'][metric]||'';
  if(metric===3){
    const t=makeTable(['层 / 头',...formula]);
    data.parts.slice(0,48).forEach((p,i)=>{
      const row=t.tBodies[0].insertRow();
      row.insertCell().append(pickButton(i,hc(i),'plain'));
      for(const v of p.scores)row.insertCell().textContent=score(v,5);
      row.classList.toggle('active',i===panelIndex());
    });
    table.replaceChildren(t);
  }else{
    const frag=document.createDocumentFragment();
    frag.append(elem('div','col','层'));
    for(let j=0;j<8;j++)frag.append(elem('div','col','H'+j));
    for(let i=0;i<48;i++){
      if(i%8===0){
        const layerPick=pickButton(49+i/8,'L'+blocks[i/8],'layerBtn');
        layerPick.setAttribute('aria-label','第 '+blocks[i/8]+' 层平均');
        frag.append(layerPick);
      }
      const obj=data.parts[i], val=score(obj.byTarget[metric],3);
      const b=pickButton(i,'','headcell');
      const a=obj.views[metric],s=obj.views[3+metric];
      const bound=Math.max(1e-10,...a.map(Math.abs),...s.map(Math.abs));
      const tip=hc(i)+' · '+titles[metric]+' · '+val;
      b.title=tip;b.setAttribute('aria-label',tip);
      b.append(elem('span','compact','H'+(i%8)),canvasMap(a,bound,metric===2),canvasMap(s,bound,metric===2),elem('span','',val));
      frag.append(b);
    }
    grid.replaceChildren(frag);
  }
  updateURL();
}
$('gallery').onchange=gallery;
$('zoom').onclick=()=>{
  const zoom=$('galleryGrid').classList.toggle('zoom');
  $('zoom').setAttribute('aria-pressed',String(zoom));
  $('zoom').textContent=zoom?'缩小':'放大';
  $('gridLabel').firstElementChild.textContent=zoom?'上 · 实拍　下 · 仿真':'实拍 / 仿真';
};
$('scoreSwitch').onclick=()=>{
  $('scoreSwitch').setAttribute('aria-pressed',String($('scoreSwitch').getAttribute('aria-pressed')!=='true'));
  gallery();
};

function showDetails(title,wide){
  detail.replaceChildren();
  dialog.classList.toggle('details',!wide);
  $('detailTitle').textContent=title;
  dialog.showModal();
}
$('close').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{
  const r=dialog.getBoundingClientRect();
  if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();
});
dialog.addEventListener('close',()=>{detail.replaceChildren();matrix.classList.remove('tracking')});
function openImage(d,k){
  const label=domains[d]+' · '+['输入图',...current.words,'A − B'][k];
  showDetails(label+(k?'　'+modeName():''),false);
  const frame=elem('div','large'),read=elem('div','reading');
  detail.append(frame,read);
  drawFrame(frame,d,k);
  if(!k){
    const a=elem('a','','打开原图');
    a.href=data.images[d].src;a.target='_blank';a.rel='noopener';
    read.append(a);return;
  }
  const update=cell=>{
    const z=selection.views[d*3+k-1][cell];
    spots(frame,cell);
    frame.classList.add('tracking');
    read.textContent='格 '+cell+'　'+z.toPrecision(8)+'　'+percent(z);
  };
  frame.onpointermove=e=>{if(e.pointerType!=='touch')update(pixel(e,frame))};
  frame.onclick=e=>update(pixel(e,frame));
  update(currentCell);
}
function openValues(){
  showDetails('逐格数值',true);
  const bar=elem('div','row'), src=elem('select'), choice=elem('select'), kind=elem('select');
  src.setAttribute('aria-label','选择层和头');choice.setAttribute('aria-label','图像与指令');kind.setAttribute('aria-label','权重类型');
  options(src,[[48,'48 头平均'],...blocks.flatMap((b,i)=>[[49+i,'L'+b+' · 层内平均'],...Array.from({length:8},(_,h)=>[i*8+h,hc(i*8+h)])])]);
  src.value=panelIndex();
  options(choice,mapping.map((z,i)=>[i,z+' · '+current.words[i%2]]));
  options(kind,[['cached','图内权重 P'],['u','全行权重 U（近似）'],['mask','掩码覆盖率']]);
  const info=elem('div','valueInfo'), box=elem('div','scroll');
  bar.append(src,choice,kind);detail.append(bar,info,box);
  function update(){
    const obj=data.parts[Number(src.value)],q=Number(choice.value),v=kind.value==='mask'?data.masks[q%2]:obj[kind.value][q];
    const m=obj.mass[q];
    info.textContent=kind.value==='mask'?'掩码覆盖率 · '+current.words[q%2]:'图像总权重 m = '+m.toPrecision(8);
    const t=makeTable(['',...Array.from({length:16},(_,j)=>j)]);
    const max=Math.max(...v);
    for(let y=0;y<12;y++){
      const row=t.tBodies[0].insertRow();row.append(elem('th','',y));
      for(let x=0;x<16;x++){
        const ix=y*16+x, cell=row.insertCell();
        cell.textContent=v[ix].toFixed(6);
        cell.title='格 '+ix+'　'+v[ix].toPrecision(9);
        cell.setAttribute('aria-label',cell.title);
        cell.style.background='color-mix(in srgb, var(--strong) '+(30*Math.sqrt(v[ix]/max))+'%, transparent)';
        cell.onclick=()=>{info.textContent='格 '+ix+' = '+v[ix].toPrecision(10)+(kind.value==='mask'?'':'　　m = '+m.toPrecision(8))};
      }
    }
    box.replaceChildren(t);
  }
  src.onchange=choice.onchange=kind.onchange=update;
  update();
}
$('values').onclick=openValues;
$('export').onclick=()=>{
  if(!data)return;
  const rows=['scene,layer,head,view,object,mass,target_real_sim,target_real_mask,target_sim_mask,real_sim,real_mask,sim_mask,delta,cell,row,col,p,u_approx,mask'];
  for(let i=0;i<55;i++){
    const obj=data.parts[i];
    const layerLabel=i===48?'all':i>=49?blocks[i-49]:blocks[Math.floor(i/8)];
    for(let q=0;q<4;q++){
      const base=[current.id,layerLabel,i<48?i%8:'mean',q<2?'real':'sim',current.words[q%2],obj.mass[q],...obj.pairs.map(a=>a[q%2]),...obj.scores].join(',');
      for(let j=0;j<192;j++)rows.push([base,j,Math.floor(j/16),j%16,obj.cached[q][j],obj.u[q][j],data.masks[q%2][j]].join(','));
    }
  }
  const file=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv;charset=utf-8;'}));
  const a=elem('a');a.href=file;a.download=current.id+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(file),15000);
};
function comparison(label,values,ids){
  const table=elem('table','similarity'),header=table.createTHead().insertRow();
  const names=['Sim','Real','Mask'];
  for(const name of [label,...names])header.append(elem('th','',name));
  const body=table.createTBody();
  const positions=[[-1,0,2],[0,-1,1],[2,1,-1]];
  for(let r=0;r<3;r++){
    const row=body.insertRow();row.append(elem('th','',names[r]));
    for(let c=0;c<3;c++){
      const cell=row.insertCell(),ix=positions[r][c];
      if(ix<0)continue;
      cell.textContent=score(values[ix]);
      if(ids && r<c)cell.id=['sSame','sReal','sSim'][ix];
    }
  }
  const delta=table.createTFoot().insertRow(),name=elem('th','','换词差图 · Sim–Real');
  name.colSpan=3;delta.append(name);
  const cell=delta.insertCell();cell.textContent=score(values[3]);if(ids)cell.id='sDelta';
  return table;
}
function showMeasurements(z,ix){
  const choice=$('targets').querySelector('[aria-pressed="true"]').dataset.target;
  const use=choice==='mean'?[0,1,2,3]:[4+Number(choice),6+Number(choice),8+Number(choice),3];
  const means=use.map(j=>matches.reduce((sum,s)=>sum+s.scores[ix][j],0)/matches.length);
  const values=use.map(j=>current.scores[ix][j]);
  $('comparisons').replaceChildren(comparison('本场景',values,true),comparison(matches.length+' 景均值',means,false));
}
for(const target of all('#targets button')){
  target.onclick=()=>{
    all('#targets button').forEach(b=>b.setAttribute('aria-pressed',String(b===target)));
    showMeasurements(selection,panelIndex());
  };
}
$('layers').onclick=()=>{
  showDetails('分层均值 · '+matches.length+' 景',true);
  const t=makeTable(['层',...formula]);
  for(const i of [48,49,50,51,52,53,54]){
    const row=t.tBodies[0].insertRow();
    const b=elem('button','plain',i===48?'全部':'L'+blocks[i-49]);
    b.onclick=()=>{
      $('listLayer').value=i===48?-1:i-49;$('listHead').value=-1;
      dialog.close();overview();
    };
    row.insertCell().append(b);
    for(const v of meanFor(i))row.insertCell().textContent=score(v);
    if(i===listIndex())row.classList.add('active');
  }
  const scroll=elem('div','scroll');scroll.append(t);detail.append(scroll);
};
$('files').onclick=()=>{
  showDetails('下载 CSV',false);
  const box=elem('div','downloads');
  for(const [label,file] of [['240 个场景','scenes'],['分层与逐头均值','summary'],['全部场景逐层逐头','scores']]){
    const link=elem('a','',label);
    link.append(elem('span','',file+'.csv'));
    link.href=file+'.csv?v=3';link.download=file+'.csv';box.append(link);
  }
  detail.append(box);
};
$('masks').onclick=()=>{
  showDetails('目标掩码',true);
  const pair=elem('div','maskPair'),read=elem('div','reading'),tiles=[];
  function show(cell){
    for(const tile of tiles)spots(tile,cell);
    read.textContent='格 '+cell+'　 A '+percent(data.masks[0][cell])+'　 B '+percent(data.masks[1][cell]);
  }
  data.masks.forEach((mask,j)=>{
    const panel=elem('div'),tile=elem('div','tile tracking'),cv=elem('canvas');
    cv.width=16;cv.height=12;
    const ctx=cv.getContext('2d');
    const pixels=ctx.createImageData(16,12);
    mask.forEach((v,i)=>{const x=255*v;pixels.data.set([x,x,x,255],4*i)});
    ctx.putImageData(pixels,0,0);
    tile.append(cv);tiles.push(tile);
    tile.onpointermove=tile.onclick=e=>show(pixel(e,tile));
    panel.append(elem('h3','',titles[j]+' · '+current.words[j]),tile);pair.append(panel);
  });
  detail.append(pair,read);show(currentCell);
};
function fromURL(){
  if(dialog.open)dialog.close();
  const params=new URLSearchParams(location.search);
  $('filters').reset();$('query').value='';$('sort').value='';
  for(const name of fields)if(params.has(name)){
    const el=$(name),v=params.get(name);
    if(name==='sort'&&!/^[0123n][+-]$/.test(v))continue;
    if(el.tagName!=='SELECT'||[...el.options].some(o=>o.value===v))el.value=v;
  }
  fold(['batch','sub','cam','object','min','max'].some(x=>$(x).value));
  layer=blocks.indexOf(Number(params.get('layer')));
  head=layer>=0 && /^[0-7]$/.test(params.get('head'))?Number(params.get('head')):-1;
  const base=params.has('base')&&/^([0-9]|[1-4][0-9]|5[0-4])$/.test(params.get('base'))?Number(params.get('base')):panelIndex();
  $('listLayer').value=base===48?-1:base>=49?base-49:Math.floor(base/8);
  $('listHead').value=base>=48?-1:base%8;
  const galleryMode=params.get('view')!=='3';
  $('scoreSwitch').setAttribute('aria-pressed',String(!galleryMode));
  $('gallery').value=/^[0-2]$/.test(params.get('view'))?params.get('view'):'2';
  $('overlay').checked=params.get('overlay')==='1';
  const s=catalog.find(x=>x.id===params.get('scene'));
  if(s){
    filter();
    if(matches.includes(s)){choose(s,true);return}
  }
  overview(history.state?.focus);
  if(history.state?.scroll!=null)window.scrollTo(0,history.state.scroll);
}
async function init(){
  const response=await fetch('scenes.json?v=3');
  if(!response.ok)throw Error('读取场景列表失败');
  catalog=await response.json();
  catalog.forEach((s,i)=>{
    s.i=i;
    s.search=[serial(i),s.id,...s.words,...pairNames(s)].join(' ').toLowerCase();
  });
  options($('object'),[...new Set(catalog.flatMap(s=>s.words))].sort().map(w=>[w,cn[w]||w]));
  history.scrollRestoration='manual';
  window.addEventListener('popstate',fromURL);
  fromURL();
}
init().catch(error=>{$('listStatus').textContent='场景列表加载失败';console.error(error)});
