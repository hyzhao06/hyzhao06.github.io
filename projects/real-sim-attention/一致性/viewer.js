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
const mob=matchMedia('(max-width:990px)');
const params=new URLSearchParams(location.search);
let catalog=[], matches=[], current, data=null, selection, pending, version=0, currentCell=0;
let layer=-1, head=-1;
const list=$('list'), matrix=$('matrix'), dialog=$('detail'), detail=$('detailBody');
const domains=['实拍','仿真'];
const formula=['同词余弦','异词余弦','差图余弦'];
const titles=['A','B','A − B'];
const mapping = ['实拍 A','实拍 B','仿真 A','仿真 B'];
const hc = i=>'L'+blocks[Math.floor(i/8)]+' · H'+(i%8);
const modeName = ()=>layer<0?'48 头平均':head<0?'L'+blocks[layer]+' 层内平均':hc(layer*8+head);
const queryFields=['query','batch','sub','cam','object','assignment','min','max','rangeMetric','sort'];
const fieldSet=new Set(queryFields);
const normalize=x=>String(x).toLowerCase().trim();
const atPoint=([x,y])=>Math.floor((x+.5)/40)+16*Math.floor((y+.5)/40);
const panelIndex=()=>layer<0?48:head<0?49+layer:layer*8+head;


function drawer(show) {
  show=show && mob.matches;
  document.body.classList.toggle('open', show);
  document.querySelector('.shade').hidden=!show;
  $('browse').setAttribute('aria-expanded',String(show));
  $('main').inert=show;
  if(show){$('done').focus();scrollActive()}
}
$('browse').onclick=()=>drawer(true);
$('done').onclick=document.querySelector('.shade').onclick=()=>drawer(false);
mob.addEventListener('change',()=>drawer(false));
function fold(active) {
  $('filters').hidden=!active;
  $('toggle').setAttribute('aria-expanded',String(active));
}
$('toggle').onclick=()=>fold($('filters').hidden);
$('filters').onsubmit=e=>e.preventDefault();
function updateURL(){
  const p=new URLSearchParams();
  if(current)p.set('scene',current.id);
  if(layer>=0)p.set('layer',blocks[layer]);
  if(head>=0 && layer>=0)p.set('head',head);
  if($('overlay').checked)p.set('overlay','1');
  if($('scoreSwitch').getAttribute('aria-pressed')==='true')p.set('view','3');
  else if($('gallery').value!=='2')p.set('view',$('gallery').value);
  for(const field of fieldSet){
    const value=$(field).value;
    if(value && !(field==='rangeMetric'&&value==='2'))p.set(field,value);
  }
  history.replaceState(null,'',location.pathname+(p.size?'?'+p:''));
}
function scrollActive(){
  const a=list.querySelector('[aria-current=true]');
  if(!a)return;
  const bounds=a.getBoundingClientRect(), viewport=list.getBoundingClientRect();
  if(bounds.top<viewport.top||bounds.bottom>viewport.bottom)list.scrollTop+=bounds.top-viewport.top-(viewport.height-bounds.height)/2;
}
function markSelected(){
  const idx=matches.indexOf(current);
  list.querySelector('[aria-current=true]')?.removeAttribute('aria-current');
  if(idx>=0)list.children[idx]?.setAttribute('aria-current','true');
  $('prev').disabled=idx<=0;
  $('next').disabled=idx<0||idx>=matches.length-1;
  $('position').textContent=(idx+1)+' / '+matches.length;
  scrollActive();
}
function filter(keep=true){
  const f=Object.fromEntries(queryFields.map(k=>[k,$(k).value]));
  const words=normalize(f.query).split(/\s+/);
  matches=catalog.filter(s=>{
    const value=s.scores[+f.rangeMetric];
    return words.every(w=>/^\d{3}$/.test(w)?serial(s.i)===w:s.search.includes(w)) &&
      (!f.batch||s.split===+f.batch)&&(!f.cam||s.cam===+f.cam)&&(!f.sub||s.sub===+f.sub)&&
      (!f.object||s.words.includes(f.object))&&(!f.assignment||s.scores[3]===+f.assignment)&&
      (f.min===''||value>=Number(f.min))&&(f.max===''||value<=Number(f.max));
  });
  const metric=f.sort?Number(f.sort[0]):2;
  if(f.sort)matches.sort((a,b)=>(a.scores[metric]-b.scores[metric])*(f.sort[1]==='-'?-1:1));
  $('sortLabel').textContent=formula[metric];
  $('count').textContent=matches.length+' / '+catalog.length;
  $('toggle').classList.toggle('active',!!(f.batch||f.cam||f.sub||f.object||f.assignment||f.min||f.max));
  const frag=document.createDocumentFragment();
  for(const s of matches){
    const a=elem('button','entry');
    a.append(elem('span','idx',serial(s.i)),elem('span','pair',pairNames(s).join(' / ')),elem('span','result',score(s.scores[metric],3)),elem('span','sid',s.id));
    a.addEventListener('click',()=>{drawer(false);choose(s,true)});
    frag.append(a);
  }
  list.replaceChildren(frag);
  list.scrollTop=0;
  if(matches.length===0){
    pending?.abort();version++;current=null;data=null;
    $('content').hidden=true;
    $('scene').textContent='一致性'; $('code').textContent='';
    const b=elem('button','','重置');
    b.onclick=reset;
    $('status').hidden=false;
    $('status').replaceChildren('没有匹配的场景',b);
    list.append(elem('p','empty','没有匹配的场景'));
    markSelected();updateURL();return;
  }
  if(!keep||!matches.includes(current)||!data)choose(keep&&matches.includes(current)?current:matches[0]);
  else {markSelected();updateURL()}
}
function reset(){
  $('filters').reset();$('query').value='';$('sort').value='';
  filter(false);
}
$('reset').onclick=reset;
for(const name of queryFields)$(name).addEventListener('input',()=>filter());
function cycle(offset){
  const s=matches[matches.indexOf(current)+offset];
  if(s)choose(s,true);
}
$('prev').onclick=()=>cycle(-1);
$('next').onclick=()=>cycle(1);
document.addEventListener('keydown',e=>{
  if(dialog.open)return;
  if(e.key==='Escape'){drawer(false);return}
  if(e.target.closest('input,select,textarea,form')||e.ctrlKey||e.metaKey||e.altKey||document.body.classList.contains('open'))return;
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
function metrics(p){
  const views=[p[0],p[1],p[0].map((a,i)=>a-p[1][i]),p[2],p[3],p[2].map((a,i)=>a-p[3][i])];
  const byTarget=[0,1,2].map(i=>cosine(views[i],views[i+3]));
  const same=(byTarget[0]+byTarget[1])/2;
  const cross=(cosine(p[0],p[3])+cosine(p[1],p[2]))/2;
  return {views,byTarget,scores:[same,cross,byTarget[2]]};
}
function unpack(bytes,images,s){
  if(bytes.byteLength!==77568)throw Error('数据文件不完整');
  const raw=Float64Array.from(new Uint16Array(bytes,0,36864),half);
  const masses=new Float32Array(bytes,73728,192);
  const means=new Float32Array(bytes,74496,768);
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
      if(i===48)norm=Float64Array.from(means.subarray(j*192,(j+1)*192));
      p.push(norm);u.push(weights);mass.push(m);
      cached.push(num===1?raw.subarray((j*48+i)*192,(j*48+i+1)*192):norm);
    }
    const z=metrics(p);
    if(i===48){
      if(z.scores.some((q,j)=>Math.abs(q-s.scores[j])>1e-5))throw Error('场景编号与数据不符');
      z.scores=s.scores.slice(0,3);
    }
    parts.push({...z,p,cached,u,mass});
  }
  return {parts,images};
}
async function choose(s,top=false){
  const generation=++version;
  if(top)window.scrollTo({top:0,behavior:'instant'});
  pending?.abort();pending=new AbortController();
  current=s;data=null;
  markSelected();updateURL();
  $('scene').textContent='场景 '+serial(s.i);
  $('code').textContent=s.id;
  document.title='场景 '+serial(s.i)+' · 一致性 · Real–Sim Attention';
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
  ['sSame','sCross','sDelta'].forEach((id,i)=>$(id).textContent=score(z.scores[i]));
  $('assignBox').hidden=ix!==48;
  $('assignmentLabel').textContent=current.scores[3]===1?'两域均正确':current.scores[5]===1?'仿真错误':current.scores[6]===1?'实拍错误':'两域错误';
  $('assignmentLabel').classList.toggle('miss',current.scores[3]!==1);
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
  $('gallery').hidden=metric===3;
  const grid=$('galleryGrid'),table=$('scoreTable');
  grid.hidden=$('gridLabel').hidden=metric===3;table.hidden=metric!==3;
  $('gridLabel').lastElementChild.textContent=['A 余弦','B 余弦','差图余弦'][metric]||'';
  if(metric===3){
    const t=makeTable(['层 / 头','A 余弦','B 余弦','同词','异词','差图','实拍 A · m','实拍 B · m','仿真 A · m','仿真 B · m']);
    data.parts.slice(0,48).forEach((p,i)=>{
      const row=t.tBodies[0].insertRow();
      row.insertCell().append(pickButton(i,hc(i),'plain'));
      for(const v of [...p.byTarget.slice(0,2),...p.scores,...p.mass])row.insertCell().textContent=score(v,5);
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
  options(kind,[['cached','图内权重 P'],['u','全行权重 U（近似）']]);
  const info=elem('div','valueInfo'), box=elem('div','scroll');
  bar.append(src,choice,kind);detail.append(bar,info,box);
  function update(){
    const obj=data.parts[Number(src.value)],q=Number(choice.value),v=obj[kind.value][q];
    const m=obj.mass[q];
    info.textContent='图像总权重 m = '+m.toPrecision(8);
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
        cell.onclick=()=>{info.textContent='格 '+ix+' = '+v[ix].toPrecision(10)+'　　m = '+m.toPrecision(8)};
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
  const rows=['scene,layer,head,view,object,mass,target_cosine,same_cosine,cross_cosine,delta_cosine,cell,row,col,p,u_approx'];
  for(let i=0;i<55;i++){
    const obj=data.parts[i];
    const layerLabel=i===48?'all':i>=49?blocks[i-49]:blocks[Math.floor(i/8)];
    for(let q=0;q<4;q++){
      const base=[current.id,layerLabel,i<48?i%8:'mean',q<2?'real':'sim',current.words[q%2],obj.mass[q],obj.byTarget[q%2],...obj.scores].join(',');
      for(let j=0;j<192;j++)rows.push([base,j,Math.floor(j/16),j%16,obj.cached[q][j],obj.u[q][j]].join(','));
    }
  }
  const file=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv;charset=utf-8;'}));
  const a=elem('a');a.href=file;a.download=current.id+'.csv';a.click();
  setTimeout(()=>URL.revokeObjectURL(file),15000);
};
async function init(){
  const response=await fetch('scenes.json');
  if(!response.ok)throw Error('读取场景列表失败');
  catalog=await response.json();
  catalog.forEach((s,i)=>{
    s.i=i;
    s.search=[serial(i),s.id,...s.words,...pairNames(s)].join(' ').toLowerCase();
  });
  options($('object'),[...new Set(catalog.flatMap(s=>s.words))].sort().map(w=>[w,cn[w]||w]));
  for(const name of fieldSet)if(params.has(name)){
    const el=$(name),v=params.get(name);
    if(el.tagName!=='SELECT'||[...el.options].some(o=>o.value===v))el.value=v;
  }
  if(['batch','sub','cam','object','min','max','assignment'].some(x=>$(x).value))fold(true);
  current=catalog.find(x=>x.id===params.get('scene'));
  layer=blocks.indexOf(Number(params.get('layer')));
  if(layer>=0 && /^[0-7]$/.test(params.get('head')))head=Number(params.get('head'));
  if(params.get('view')==='3')$('scoreSwitch').setAttribute('aria-pressed','true');
  else if(/^[0-2]$/.test(params.get('view')))$('gallery').value=params.get('view');
  $('overlay').checked=params.get('overlay')==='1';
  filter();
}
init().catch(error=>{$('status').textContent='场景列表加载失败';console.error(error)});
