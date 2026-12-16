import { totals } from './network-dashboard-model.js';

// Each chart uses a fixed logical coordinate space. CSS scales the drawing
// and hit testing together, including on high-density touch screens.
function drawing(canvas,width,height,inspect) {
  const scale=Math.min(2,window.devicePixelRatio||1);
  canvas.width=width*scale;
  canvas.height=height*scale;
  const ctx=canvas.getContext('2d');
  ctx.scale(scale,scale);
  const hits=[];
  const ink=getComputedStyle(canvas).color;
  canvas.onclick=event=>{
    const rect=canvas.getBoundingClientRect();
    const x=(event.clientX-rect.left)*canvas.width/rect.width,y=(event.clientY-rect.top)*canvas.height/rect.height;
    const match=hits.findLast(({path})=>ctx.isPointInPath(path,x,y));
    if(match)inspect(match.item);
  };
  return {ctx,ink,hits};
}

const palette=['#117c72','#5263b8','#c16b2c','#a64876','#2872a1','#80662a','#737482'];

export function flowLayout(rows,keys) {
  // Coalesce the tail per dimension, retaining all original rows for evidence.
  const columns=keys.map(key=>{
    const ranked=totals(rows,key);
    const top=ranked.length>7?ranked.slice(0,6):ranked;
    const nodes=new Map();
    for(const [id,count] of top)nodes.set(id,{key,id,count,rows:[]});
    if(top.length<ranked.length)nodes.set(null,{key,id:null,count:ranked.slice(6).reduce((a,r)=>a+r[1],0),rows:[]});
    for(const row of rows)(nodes.get(row[key])||nodes.get(null)).rows.push(row);
    return [...nodes.values()];
  });
  const links=[];
  for(let i=0;i<2;i++){
    const target=new Map(columns[i+1].flatMap(node=>node.rows.map(row=>[row,node])));
    for(const left of columns[i])for(const right of columns[i+1]){
      const subset=left.rows.filter(row=>target.get(row)===right);
      if(subset.length)links.push({left,right,rows:subset,count:subset.reduce((a,r)=>a+r.count,0)});
    }
  }
  return {columns,links};
}

export function paintFlow(canvas,layout,label,inspect) {
  const {ctx,ink,hits}=drawing(canvas,1000,536,inspect);
  const total=layout.columns[0].reduce((a,node)=>a+node.count,0);
  const unit=300/total;
  layout.columns.forEach((column,i)=>{
    const gap=(530-300)/column.length;
    let y=gap/2;
    column.forEach((node,j)=>{
      Object.assign(node,{x:[144,495,846][i],y,incoming:y,outgoing:y,height:node.count*unit,color:palette[j]});
      y+=gap+node.height;
    });
  });
  for(const item of layout.links){
    const {left,right,count}=item;
    const path=new Path2D(),x=left.x+10,y=left.outgoing,xx=right.x,yy=right.incoming,h=count*unit,mid=(x+xx)/2;
    path.moveTo(x,y);
    path.bezierCurveTo(mid,y,mid,yy,xx,yy);
    path.lineTo(xx,yy+h);
    path.bezierCurveTo(mid,yy+h,mid,y+h,x,y+h);
    path.closePath();
    ctx.fillStyle=left.color+'80';ctx.fill(path);
    hits.push({path,item});
    left.outgoing+=h;right.incoming+=h;
  }
  layout.columns.forEach((column,i)=>column.forEach(item=>{
    const {x,y,height,color}=item,mid=y+height/2;
    ctx.fillStyle=color;ctx.fillRect(x,y,10,Math.max(1,height));
    const text=label(item);
    const path=new Path2D();
    path.rect(x-5,y-3,20,Math.max(8,height+6));
    const cx=i===0?70:i===1?500:930, w=i===1?172:138;
    path.rect(cx-w/2,mid-15,w,30);
    ctx.fillStyle='#fff';ctx.fillRect(cx-w/2,mid-15,w,30);
    ctx.fillStyle='#132738';ctx.font='600 15px system-ui';ctx.textAlign='center';
    ctx.fillText(text.length>20?text.slice(0,19)+'…':text,cx,mid+5,w-6);
    hits.push({path,item});
  }));
}

export function paintOrbit(canvas,centre,links,label,color,inspect) {
  const {ctx,hits,ink}=drawing(canvas,660,660,inspect);
  const first=links.filter(link=>link.hop===1);
  const positions=new Map([[centre.id,[330,330]]]);
  for(const item of links){
    const index=first.findIndex(link=>link.id===(item.hop===1?item.id:item.from));
    const angle=index*2*Math.PI/first.length-Math.PI/2;
    const r=item.hop===2?298:first.length===links.length?246:190;
    const x=330+r*Math.cos(angle),y=330+r*Math.sin(angle);
    positions.set(item.id,[x,y]);
    ctx.beginPath();ctx.moveTo(...positions.get(item.from));ctx.lineTo(x,y);
    ctx.strokeStyle=ink;ctx.globalAlpha=.35;ctx.lineWidth=1+3*item.value/links[0].value;
    ctx.stroke();ctx.globalAlpha=1;
  }
  [...links,centre].forEach((item,index)=>{
    const [x,y]=positions.get(item.id),main=item===centre;
    const path=new Path2D();
    path.arc(x,y,main?76:24,0,Math.PI*2);
    ctx.fillStyle='#fff';ctx.fill(path);ctx.lineWidth=5;ctx.strokeStyle=color(item);ctx.stroke(path);
    ctx.fillStyle='#132738';ctx.font='bold 20px system-ui';ctx.textAlign='center';
    if(main){
      const name=label(item);
      ctx.fillText(name.length>24?name.slice(0,23)+'…':name,x,y+6,133);
    }else ctx.fillText(String(index+1),x,y+6,38);
    hits.push({path,item});
  });
}
