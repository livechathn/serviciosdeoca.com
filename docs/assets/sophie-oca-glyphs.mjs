import { Euler, OrthographicCamera, Vector3 } from './vendor/three-0.160.1.module.mjs';

// Each plate is a static orthographic drawing, made from projected text glyphs.
const rotation = new Euler(-Math.PI / 9, Math.PI / 5, 0, 'XYZ');
const view = new OrthographicCamera(-1, 1, 1, -1, 0.1, 32);
const symbol = { node: '+', solid: '▪', light: '·', route: '×' };
view.position.z = 10;
view.updateMatrixWorld();

function line(out, a, b, count, glyph = 'light') {
  for (let i = 0; i <= count; i++) {
    out.push({ p: new Vector3(...a).lerp(new Vector3(...b), i / count), glyph });
  }
}

function frame(out, x, y, z, w, h, d) {
  for (const dz of [-d, d]) {
    line(out, [x-w,y-h,z+dz], [x+w,y-h,z+dz], 10);
    line(out, [x-w,y+h,z+dz], [x+w,y+h,z+dz], 10);
    for (const dx of [-w, w]) {
      line(out, [x+dx,y-h,z+dz], [x+dx,y+h,z+dz], 12);
    }
  }
  for (const dx of [-w, w]) for (const dy of [-h, h]) {
    line(out, [x+dx,y+dy,z-d], [x+dx,y+dy,z+d], 8, 'route');
  }
}

function buildings(out) {
  for (const [x,y,z,w,h] of [[-1.05,-.25,0,.55,1.3],[.15,.15,.05,.55,1.7],[1.2,-.65,.2,.45,.9]]) {
    frame(out,x,y,z,w,h,.43);
    for (let row=1;row<7;row++) for (let col=1;col<5;col++) {
      out.push({ p:new Vector3(x-w+col*w/2.5,y-h+row*h/3.5,z+.44),glyph:(row+col)%3 ? 'solid':'node' });
    }
  }
}

function house(out) {
  frame(out,0,-.55,0,1.2,.8,.9);
  for (const z of [-.9,.9]) {
    line(out,[-1.2,.25,z],[0,1.45,z],14,'route');
    line(out,[0,1.45,z],[1.2,.25,z],14,'route');
  }
  line(out,[0,1.45,-.9],[0,1.45,.9],12,'solid');
  frame(out,.55,-.35,.94,.26,.25,0);
  line(out,[-.46,-1.35,.93],[-.46,-.3,.93],9,'solid');
  line(out,[-.46,-.3,.93],[.04,-.3,.93],6,'solid');
  line(out,[.04,-.3,.93],[.04,-1.35,.93],9,'solid');
}

function flows(out) {
  for (const [x,y,z] of [[-1.35,0,.25],[0,.8,0],[0,-.8,0],[1.35,0,-.25]]) {
    frame(out,x,y,z,.3,.28,.22);
    out.push({p:new Vector3(x,y,z),glyph:'node'});
  }
  for (const y of [-.8,.8]) {
    line(out,[-1.05,0,.25],[-.3,y,0],16,'route');
    line(out,[.3,y,0],[1.05,0,-.25],16,'route');
  }
}

const art = new Map([['edificios',buildings],['casa',house],['flujos',flows]]);

for (const canvas of document.querySelectorAll('canvas[data-glyph]')) {
  const ctx = canvas.getContext('2d');
  const shape = art.get(canvas.dataset.glyph);
  if (!ctx || !shape) continue;
  const points = [];
  shape(points);
  const projected = points.map(({p,glyph}) => ({p:p.applyEuler(rotation).project(view),glyph}));
  const extent = Math.max(...projected.map(({p}) => Math.max(Math.abs(p.x),Math.abs(p.y))));
  const draw = () => {
    const {width,height} = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1,2);
    canvas.width = Math.round(width*dpr);
    canvas.height = Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.font = `${Math.max(8,Math.min(width,height)*.037)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const scale = Math.min(width,height)*.42/extent;
    for (const {p,glyph} of projected) {
      ctx.fillStyle = glyph === 'light' ? '#ac9b75' : '#e4ce9e';
      ctx.fillText(symbol[glyph],width/2+p.x*scale,height/2-p.y*scale);
    }
    canvas.parentElement.dataset.drawn = '';
  };
  draw();
  if (typeof ResizeObserver === 'function') new ResizeObserver(draw).observe(canvas);
  else window.addEventListener('resize',draw,{passive:true});
}
