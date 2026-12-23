// One material for the whole town: a code per vertex selects a procedural surface.
import * as THREE from 'three';
import { U, UTIL, SKY, FOG, FAR, LAMP, CUT, shared, sunHook, pick } from './glsl.js';
import { MEGAV } from './mega.js';

const FRAG = /* glsl */`
{
  int m = int(vCode + 0.5); vec2 uv = vUV; vec3 base = vCol.rgb*vCol.rgb*(0.75+0.25*vCol.rgb);
  float ao = vCol.a, ro = 0.88, me = 0.0; vec3 em = vec3(0.0); vec2 bump = vec2(0.0); vec3 col = base; float refl = 0.0; vec3 rN = dlNW;
  vec2 q = m==8||m==9||m==10||m==14||m==15||m==20 ? dlW.xz : uv; float dist = length(dlW-cameraPosition);
  vec4 nL = texture2D(uNoise, q*0.043), nS = texture2D(uNoise, q*0.41+0.3);
  vec4 tw = dlTown(dlW, dlNW); float inn = dlInside(tw, dlW, dlNW);
  if(m==1){
    vec2 b = vec2(uv.x/0.36, uv.y/0.13); float row = floor(b.y); b.x += 0.5*mod(row,2.0);
    float k = dlHash2(vec2(floor(b.x),row)+vB), aa = fwidth(b.y); vec2 f = abs(fract(b)-0.5);
    float fade = clamp(1.7-aa*1.8,0.0,1.0), mo = mix(0.18, max(smoothstep(0.44-aa*0.5,0.48,f.x), smoothstep(0.36-aa*0.5,0.45,f.y)), fade);
    col = base*(0.80+0.40*mix(0.5,k,fade))*(0.80+0.34*nS.g); col = mix(col, base*0.5+vec3(0.20,0.18,0.15), mo*0.6);
    col *= 0.86+0.26*nL.r; float st = smoothstep(0.52,0.8, texture2D(uNoise, vec2(uv.x*0.23, uv.y*0.02)+vB).g); col *= 1.0-0.28*st;
  } else if(m==2 || m==3 || m==7){                 // glazing: 2 window, 3 shopfront, 7 whole facade far away
    vec2 g = uv, id; float wn = 1.0;
    if(m==7){ vec2 pr = vec2(2.7+floor(dlHash(vB)*3.0)*0.3, 3.1); g = uv/pr; id = floor(g); g = fract(g); vec2 mr = vec2(mix(0.16,0.28,dlHash(vB+3.0)), 0.25);
      vec2 aa = fwidth(uv/pr); vec2 a = smoothstep(mr-aa,mr+aa,g)*(1.0-smoothstep(1.0-mr*vec2(1.0,0.7)-aa,1.0-mr*vec2(1.0,0.7)+aa,g)); wn = a.x*a.y;
      wn = mix(wn, (1.0-2.0*mr.x)*0.55, clamp(max(aa.x,aa.y)*1.5-0.4,0.0,1.0)); g = (g-mr)/(1.0-2.0*mr); }
    else { id = floor(g); g = fract(g); }
    float h = dlHash2(id+vB*1.7), h2 = dlHash(h*91.7), lit = uLit; if(vId > 0.5){ float l = texture2D(uBld, vec2((vId+0.5)/256.0,0.5)).r; if(l < 0.99) lit = l*1.01; }
    vec2 aw = fwidth(g); float fr = 0.0;
    if(m==2){ vec2 e = min(g, 1.0-g); fr = 1.0-smoothstep(0.045,0.045+aw.x,e.x)*smoothstep(0.035,0.035+aw.y,e.y);
      fr = max(fr, 1.0-smoothstep(0.02,0.02+aw.y,abs(g.y-0.52))); fr = max(fr, (1.0-smoothstep(0.018,0.018+aw.x,abs(g.x-0.5)))*step(0.5,h2)); }
    if(m==3){ vec2 e = min(g,1.0-g); fr = 1.0-smoothstep(0.02,0.02+aw.x,e.x)*smoothstep(0.02,0.02+aw.y,e.y); fr = max(fr, 1.0-smoothstep(0.012,0.012+aw.y,abs(g.y-0.80))); }
    float on = m==3 ? 1.0 : step(1.0-lit, h);
    vec3 room = mix(vec3(0.030,0.040,0.048), vec3(0.075,0.070,0.062), g.y);
    float bl = step(0.52,h2)*step(1.0-g.y, 0.18+0.6*dlHash(h2*33.0)); vec3 blind = mix(vec3(0.55,0.50,0.42), vec3(0.62,0.42,0.30), step(0.8,h2));
    if(m!=3) room = mix(room, blind*0.55, bl*0.8);
    if(m==3){ float shelf = g.y < 0.30 ? 0.0 : g.y < 0.56 ? 1.0 : 2.0; float y0 = shelf < 0.5 ? 0.04 : shelf < 1.5 ? 0.32 : 0.58, gx = g.x*(shelf < 0.5 ? 5.0 : 9.0)+h*3.0; float k1 = dlHash2(vec2(floor(gx),shelf+floor(h*40.0))), k2 = dlHash(k1*51.0); float hh = (shelf < 0.5 ? 0.11 : 0.07)+0.10*k1, wd = 0.22+0.22*k2; vec2 o = vec2(fract(gx)-0.5, (g.y-y0)/hh); float bx = step(abs(o.x), k2 > 0.5 ? wd : wd*sqrt(max(0.0, 1.0-pow(abs(o.y*2.0-1.0),2.0))))*step(0.0,o.y)*step(o.y,1.0)*step(0.18,k1);
      vec3 gd = k2 < 0.25 ? vec3(0.50,0.13,0.08) : k2 < 0.45 ? vec3(0.62,0.42,0.14) : k2 < 0.62 ? vec3(0.13,0.30,0.30) : k2 < 0.8 ? vec3(0.60,0.52,0.40) : vec3(0.20,0.24,0.12); vec3 back = vec3(0.58,0.37,0.18)*(0.32+0.75*g.y)*(0.85+0.3*texture2D(uNoise, uv*0.7+h).r); float ledge = (1.0-smoothstep(0.0,0.012,abs(g.y-0.31)))+(1.0-smoothstep(0.0,0.012,abs(g.y-0.57))); back = mix(back, vec3(0.16,0.09,0.05), clamp(ledge,0.0,1.0)); room = mix(back, gd*(0.7+0.5*o.y), bx*0.95); }
    vec3 warm = mix(vec3(1.0,0.60,0.26), vec3(1.0,0.74,0.46), step(0.6,h2)); if(h2 > 0.93) warm = vec3(0.45,0.62,1.0);
    em = m==3 ? room*mix(0.75, 0.95, uNight)*(1.0-fr) : on*warm*(0.45+0.55*g.y)*(1.0-fr)*wn*(1.0-0.5*bl);
    col = mix(m==7 ? base*(0.86+0.24*nL.r)*(0.92+0.14*nS.g) : base, room, wn*(1.0-fr)); refl = wn*(1.0-fr); ro = mix(0.8,0.35,refl); rN = normalize(dlNW + (vec3(h,h2,dlHash(h2*7.0))-0.5)*0.10);
    if(m!=7 && dist < 46.0 && wn*(1.0-fr) > 0.0){ // a real little room behind the glass, by ray
      vec3 vd = normalize(dlW-cameraPosition); vec3 T = normalize(vec3(dlNW.z,0.0,-dlNW.x)); vec2 sz = m==3 ? vec2(2.3,2.6) : vec2(1.3,1.8); vec3 d = vec3(dot(vd,T), vd.y, max(-dot(vd,dlNW),0.05)); vec2 o = g*sz; float D = m==3 ? 2.6 : 3.4; vec2 lo = m==3 ? vec2(0.0,-0.45) : vec2(-1.1,-0.85), hi = m==3 ? sz+vec2(0.0,0.35) : sz+vec2(1.1,0.55);
      vec2 tw2 = (mix(lo,hi,step(0.0,d.xy))-o)/(d.xy+1e-5*sign(d.xy+1e-6)); float tb = D/d.z, t = min(tb, min(tw2.x, tw2.y)); vec3 p = vec3(o,0.0)+d*t; vec3 wc = 0.45+0.35*cos(6.28*(h*3.0+vec3(0.0,0.25,0.45))); wc = mix(vec3(0.62,0.50,0.36), wc*vec3(0.75,0.62,0.50), 0.55); vec3 rc; float dim = mix(1.0,0.55,p.z/D);
      if(m==3){
        if(t==tb || t==tw2.x){ float u = t==tb ? p.x : p.z; float sy = (p.y+0.45)/0.62, row = floor(sy); vec2 c2 = vec2(floor(u/0.24), row); float k1 = dlHash2(c2+h*31.0), k2 = dlHash(k1*51.0), hh = 0.35+0.5*k1; vec2 q2 = vec2(fract(u/0.24)-0.5, fract(sy)); float ob = step(abs(q2.x), 0.24+0.2*k2)*step(q2.y, hh)*step(0.14,k1)*step(0.06,q2.y); vec3 gd = k2<0.25 ? vec3(0.62,0.16,0.09) : k2<0.45 ? vec3(0.75,0.50,0.16) : k2<0.62 ? vec3(0.14,0.36,0.36) : k2<0.8 ? vec3(0.72,0.62,0.48) : vec3(0.24,0.30,0.14); rc = mix(wc*0.5, gd, ob); if(q2.y < 0.06) rc = vec3(0.30,0.18,0.10); rc *= t==tb ? 1.0 : 0.75; }
        else rc = p.y > 0.0 ? vec3(0.85,0.75,0.60) : mix(vec3(0.42,0.26,0.13), vec3(0.62,0.52,0.40), step(0.5,fract((floor(p.x*2.0)+floor(p.z*2.0))*0.5)));
        // display in the window itself
        float td = 0.42/d.z; vec2 pd = o+d.xy*td; if(td < t && pd.y < 1.25 && pd.y > -0.02){ float cx = floor(pd.x/0.46), k1 = dlHash2(vec2(cx,h*77.0)), k2 = dlHash(k1*17.0), hh = 0.22+0.75*k1*k1, y = pd.y/hh; vec2 q2 = vec2(fract(pd.x/0.46)-0.5, y); float shp = k2<0.35 ? 0.34-0.12*y : k2<0.65 ? 0.36*sqrt(max(0.0,1.0-pow(abs(y*2.0-1.0),2.0))) : 0.13+0.22*step(0.72,y)+0.14*step(y,0.12); if(y<1.0 && abs(q2.x)<shp && k1>0.12){ vec3 gd = 0.5+0.42*cos(6.28*(k2*2.3+h+vec3(0.02,0.36,0.62))); rc = mix(gd, vec3(0.75,0.62,0.45), 0.25)*(0.75+0.4*y)*(1.0-0.5*abs(q2.x)/shp*step(0.0,q2.x)); dim = 1.15; } }
        rc *= dim*(0.70+0.35*uNight); em = rc*vec3(1.0,0.86,0.66)*0.80*(1.0-fr);
      } else {
        if(t==tb){ rc = wc; vec2 q2 = p.xy; float k1 = dlHash(h*13.0); if(q2.y < 0.0 && k1 < 0.7) rc = mix(vec3(0.30,0.16,0.10), vec3(0.16,0.24,0.30), step(0.35,k1)); vec2 pc = abs(q2-vec2(0.2+0.8*k1,0.95)); if(pc.x<0.32 && pc.y<0.24) rc = pc.x>0.27||pc.y>0.19 ? vec3(0.55,0.40,0.18) : 0.4+0.35*cos(6.28*(k1*5.0+vec3(0.0,0.3,0.6))); if(abs(q2.x-(-0.55+0.4*k1))<0.10 && q2.y<0.7) rc = vec3(0.95,0.80,0.55)*(0.5+on); }
        else if(t==tw2.x){ rc = wc*0.8; float u = p.z; if(u>0.8 && u<2.0 && p.y<0.9) rc = mix(vec3(0.30,0.18,0.11), 0.35+0.3*cos(6.28*(dlHash2(vec2(floor(u*9.0),floor(p.y*3.0)))+vec3(0.0,0.3,0.6))), step(0.12,fract(p.y*3.0))); }
        else rc = p.y > 0.0 ? vec3(0.80,0.74,0.64) : vec3(0.36,0.22,0.12);
        float lampd = length(p-vec3(sz.x*0.5, 1.7, 1.5)); vec3 lit3 = rc*(on > 0.5 ? warm*(0.35+1.25/(0.6+lampd*lampd*0.5)) : vec3(0.16,0.17,0.18)*mix(1.0,0.10,uNight)*(1.4-p.z/D)); float cur = step(abs(g.x-0.5), 0.5)*step(0.5-0.10-0.16*h2, abs(g.x-0.5))*step(0.25,h2); lit3 = mix(lit3, mix(vec3(0.72,0.62,0.50),vec3(0.60,0.28,0.22),step(0.7,h))*(on > 0.5 ? warm*0.75 : vec3(0.20)*mix(1.0,0.12,uNight))*(0.8+0.25*sin(g.x*90.0)), cur);
        room = lit3; em = mix(room, blind*0.62*(on > 0.5 ? warm*1.1 : vec3(0.30)*mix(1.0,0.10,uNight)), bl)*(1.0-fr);
      }
      float fadeP = smoothstep(46.0, 34.0, dist); col = mix(col, base*fr, fadeP); refl *= m==3 ? 0.62 : 0.8;
    }
  } else if(m==32){                                // far house wall: uv counts bays and storeys
    int sb = int(vT+0.5); int st = sb & 3, shu = (sb>>2) & 3, fi = (sb>>4) & 3; vec2 id = floor(uv), g = fract(uv), aa = max(fwidth(uv), vec2(1e-4));
    vec2 hw = st==2 ? vec2(0.385,0.0) : st==3 ? vec2(0.425,0.0) : vec2(0.232,0.0); float y0 = st==2 ? 0.19 : 0.27, y1 = st==2 ? 0.95 : st==3 ? 0.74 : 0.835; vec2 c = vec2(abs(g.x-0.5), g.y);
    #define BX(w,a,b) ((1.0-smoothstep(w-aa.x*0.7,w+aa.x*0.7,c.x))*smoothstep(a-aa.y*0.7,a+aa.y*0.7,c.y)*(1.0-smoothstep(b-aa.y*0.7,b+aa.y*0.7,c.y)))
    float wn = BX(hw.x,y0,y1), sill = BX(hw.x+0.045,y0-0.045,y0), lin = st==0||st==2 ? BX(hw.x+0.04,y1,y1+0.07) : 0.0, sh = shu>0 ? BX(hw.x+0.20,y0,y1)*(1.0-wn) : 0.0, band = st==1||st==3 ? BX(0.6,-0.1,0.05)+BX(0.6,0.985,1.1) : 0.0;
    float h = dlHash2(id+vB*1.7), h2 = dlHash(h*91.7), lit = uLit; if(vId > 0.5){ float l = texture2D(uBld, vec2((vId+0.5)/256.0,0.5)).r; if(l < 0.99) lit = l*1.01; } float on = step(1.0-lit, h);
    vec2 wp = vec2((g.x-0.5)/hw.x*0.5+0.5, (g.y-y0)/(y1-y0)); float fw = min(wp.x,1.0-wp.x), fr = clamp((1.0-smoothstep(0.05,0.05+aa.x/hw.x*0.5,fw))+(1.0-smoothstep(0.03,0.03+aa.y*1.7,abs(wp.y-0.52))), 0.0, 1.0); float top = smoothstep(0.80,0.98,wp.y)*0.7;
    vec3 trim = vec3(0.70,0.63,0.50), frc = st==3||st==2 ? vec3(0.03,0.04,0.045) : st==0 ? (fi==0 ? vec3(0.74,0.69,0.58) : fi==1 ? vec3(0.04,0.06,0.055) : vec3(0.08,0.035,0.025)) : vec3(0.74,0.69,0.58), shc = shu==1 ? vec3(0.085,0.16,0.125) : shu==2 ? vec3(0.155,0.11,0.07) : vec3(0.055,0.11,0.17);
    float bl = step(0.52,h2)*step(1.0-wp.y, 0.18+0.6*dlHash(h2*33.0)); vec3 blind = mix(vec3(0.55,0.50,0.42), vec3(0.62,0.42,0.30), step(0.8,h2)), warm = mix(vec3(1.0,0.60,0.26), vec3(1.0,0.74,0.46), step(0.6,h2)); if(h2 > 0.93) warm = vec3(0.45,0.62,1.0);
    vec3 wallc = base*(0.84+0.26*nL.r)*(st==0||st==2 ? 0.86+0.16*nS.g : 0.92+0.14*nS.g); vec3 room = mix(mix(vec3(0.030,0.040,0.048), vec3(0.075,0.070,0.062), wp.y), blind*0.55, bl*0.8)*(1.0-top);
    col = mix(wallc, trim, clamp(band*0.8+sill+lin*0.75,0.0,1.0)); col = mix(col, shc, sh); col = mix(col, mix(room, frc, fr), wn); em = on*warm*(0.45+0.55*wp.y)*(1.0-fr)*wn*(1.0-0.5*bl)*(1.0-top); refl = wn*(1.0-fr); ro = mix(0.85,0.35,refl); rN = normalize(dlNW + (vec3(h,h2,dlHash(h2*7.0))-0.5)*0.10);
  } else if(m==4){
    vec3 w = abs(dlNW); w = w*w*w; w /= w.x+w.y+w.z; vec3 lp = dlW*0.36;
    vec4 l2 = texture2D(uAgg, lp.zy)*w.x+texture2D(uAgg, lp.xz)*w.y+texture2D(uAgg, lp.xy)*w.z; vec4 l1 = texture2D(uNoise, dlW.xz*0.21+dlW.y*0.13);
    vec4 l3 = texture2D(uAgg, lp.zy*2.7)*w.x+texture2D(uAgg, lp.xz*2.7)*w.y+texture2D(uAgg, lp.xy*2.7)*w.z; l2 = mix(l2, l3, smoothstep(30.0, 9.0, dist)*0.75);
    #ifdef CUTS
    if(dist < 30.0){ float rim = abs(dot(dlNW, normalize(dlW-cameraPosition))); if(rim < (0.42*(1.0-l2.b)+0.10*l2.a)*smoothstep(30.0,16.0,dist)) discard; }
    #endif
    float s = 0.20+0.62*l2.b*(0.55+0.65*l2.a)+0.30*l1.b; col = base*(0.42+1.05*s); col = mix(col, col*vec3(1.22,1.10,0.60), smoothstep(0.5,0.8,l1.g)*0.55);
    bump = (l2.rg*2.0-1.0)*2.2; vec3 vd = normalize(dlW-cameraPosition); em = base*vec3(1.2,1.0,0.35)*pow(max(dot(vd,uSunDir),0.0),2.0)*0.35*(1.0-uNight);
    ao *= 0.55+0.75*s; ro = 0.8;
  } else if(m==5){ ro = 0.5; me = 0.25; col *= 0.92+0.14*nS.g; if(inn > 0.5){ refl = 0.75; col *= 0.62; } }
  else if(m==6){ float st = smoothstep(0.5,0.8, texture2D(uNoise, vec2(uv.x*0.3, uv.y*0.03)+vB).g); col = base*(0.84+0.24*nL.r)*(0.92+0.15*nS.b)*(1.0-0.24*st); }
  else if(m==8){ vec4 f = texture2D(uAgg, q*0.33); col = base*(0.80+0.36*nL.g)*(0.86+0.26*nS.a)*(0.93+0.14*f.b);
    float cr = 1.0-smoothstep(0.012,0.035, texture2D(uCrack, q*0.036).r); col *= 1.0-0.38*cr*smoothstep(0.4,0.7,nL.b);
    float pt = smoothstep(0.66,0.665, texture2D(uNoise, floor(q/vec2(3.1,2.3))*0.137).b); col *= 1.0-0.22*pt; float oil = smoothstep(0.60,0.90,texture2D(uNoise,q*0.09+0.61).g); col = mix(col, col*vec3(0.62,0.61,0.64), oil*0.55); float tr = max(smoothstep(0.10,0.02,abs(fract(q.x*0.143+nL.g*0.12)-0.5)),smoothstep(0.10,0.02,abs(fract(q.y*0.143+nL.b*0.12)-0.5))); col *= 1.0-0.13*tr*smoothstep(0.45,0.7,nL.a); ro = 0.86-0.12*nL.r-0.25*oil; }
  else if(m==9){ // slabs with their own tone, worn edges, stains and old repairs
    vec2 t = floor(q/1.15), tf = abs(fract(q/1.15)-0.5); float ts = dlHash2(t+3.7), sub = step(0.80, dlHash2(t+17.0)); vec4 g9 = texture2D(uAgg, q*0.55); vec3 slab = ts > 0.93 ? vec3(0.72,0.72,0.76) : ts < 0.10 ? vec3(1.10,0.98,0.84) : vec3(1.0);
    col = base*slab*(0.80+0.30*dlHash2(t))*(0.82+0.28*nL.r)*(0.84+0.24*nS.g+0.09*g9.b); col *= 1.0-0.10*smoothstep(0.36,0.5,max(tf.x,tf.y));
    col *= 1.0-0.42*max(dlLine(q.x,1.15,0.02),dlLine(q.y,1.15,0.02)); col *= 1.0-0.30*sub*max(dlLine(q.x+0.575,1.15,0.012),dlLine(q.y+0.575,1.15,0.012));
    float ck = 1.0-smoothstep(0.010,0.030, texture2D(uCrack, q*0.11).r); col *= 1.0-0.40*ck*step(0.86,dlHash2(t+31.0)); col = mix(col, col*vec3(0.66,0.63,0.62), smoothstep(0.62,0.80,texture2D(uNoise,q*0.11+0.37).b)*0.55);
    vec2 gq = floor(q*2.3); float gm = dlHash2(gq+5.0); col *= 1.0-0.35*step(0.94,gm)*smoothstep(0.09,0.06,length(fract(q*2.3)-0.3-0.4*dlHash(gm*91.0)))*smoothstep(14.0,6.0,dist); ro = 0.84; }
  else if(m==10){ float s = texture2D(uNoise,q*0.9).b, s2 = texture2D(uNoise,q*0.13).g; col = base*(0.62+0.75*s)*(0.72+0.42*nL.r+0.16*s2); col = mix(col, col*vec3(1.22,1.04,0.62), smoothstep(0.5,0.8,nL.g)*0.45); col = mix(col, col*vec3(0.70,0.92,0.72), smoothstep(0.52,0.72,texture2D(uNoise,q*0.021+0.7).b)*0.5); bump=(nS.gb-0.5)*1.2;
    float fl = step(0.80, dlHash2(floor(q*3.0)))*smoothstep(0.55,0.75,s2)*step(length(fract(q*3.0)-0.5),0.20)*smoothstep(34.0,16.0,dist); col = mix(col, mix(vec3(0.75,0.52,0.10),vec3(0.75,0.70,0.62),step(0.5,dlHash2(floor(q*3.0)+7.0))), fl); }
  else if(m==11){ vec4 a2 = texture2D(uAgg, uv*0.6); float p = smoothstep(0.40,0.60,nL.r); col = base*mix(0.62*(0.9+0.2*nS.g), 0.82+0.45*a2.b*a2.a, p); col *= 1.0-0.3*(1.0-p)*dlLine(uv.x,1.4,0.015); }
  else if(m==12){ float s = smoothstep(-0.03,0.03, abs(fract(uv.x/0.8)-0.5)-0.25); col = mix(base, vec3(0.80,0.75,0.66), s); ro = 0.75; }
  else if(m==13){ vec2 w = texture2D(uNoise, dlW.xz*0.09+uTime*0.008).rg-texture2D(uNoise, dlW.xz*0.13-uTime*0.011).gr; vec2 w2 = texture2D(uNoise, dlW.xz*0.5+uTime*vec2(0.03,0.012)).rg-0.5; rN = normalize(vec3(w.x*0.20+w2.x*0.06,1.0,w.y*0.20+w2.y*0.06)); refl = 1.0; col = mix(vec3(0.020,0.075,0.070), vec3(0.03,0.11,0.10), nL.r)*(1.0-0.85*uNight); ro = 0.2; }
  else if(m==14){ vec4 f = texture2D(uAgg, q*0.24), f2 = texture2D(uAgg, q*0.52); float d = smoothstep(0.34,0.66, nL.r*0.65+nS.r*0.35); col = mix(base*(0.72+0.4*f2.b)*(0.7+0.5*f2.a), base*vec3(0.95,0.85,0.7)*(0.72+0.5*nS.g), d); bump = (f.rg*2.0-1.0)*0.7*(1.0-d*0.6); }
  else if(m==15){ float w = smoothstep(0.30,0.52, nS.a*0.45+nS.g*0.4+nL.b*0.35); col = mix(vec3(0.085,0.083,0.085), base, 0.30+0.62*w); }
  else if(m==16){ em = base*mix(0.9, 2.6, max(uNight, inn)); }
  else if(m==17){ float id = floor(uv.x/0.2); vec4 g = texture2D(uNoise, vec2(uv.x*2.0,uv.y*0.12)); col = base*(0.74+0.42*dlHash(id+vB))*(0.8+0.35*g.b); col *= 1.0-0.45*dlLine(uv.x,0.2,0.012); }
  else if(m==18){ float r = sin(uv.x*22.0), fa = clamp(1.0-fwidth(uv.x)*8.0,0.0,1.0); col = base*(0.93+0.10*r*fa)*(0.86+0.2*nL.r); bump = vec2(cos(uv.x*22.0)*0.55*fa,0.0); ro = 0.55; }
  else if(m==19){ float r = fract(uv.y/0.32); col = base*(0.70+0.42*r)*(0.84+0.3*dlHash2(floor(vec2(uv.x/0.28,uv.y/0.32)))); }
  else if(m==20){ col = base*(0.88+0.2*nL.r)*(0.93+0.12*nS.b); ro = 0.7; }
  else if(m==21){ float id = floor(uv.x/0.16), oy = uv.y+dlHash(id)*1.7; vec4 g = texture2D(uNoise, vec2(uv.x*2.6,uv.y*0.16)+dlHash(id)); col = base*(0.80+0.30*dlHash2(vec2(id,floor(oy/1.7))))*(0.84+0.3*g.b); col *= 1.0-0.42*max(dlLine(uv.x,0.16,0.006),dlLine(oy,1.7,0.006)); ro = 0.5; refl = 0.25; } // floor boards
  else if(m==22){ vec2 t = floor(uv/0.5); float c = mod(t.x+t.y,2.0); col = mix(base, vec3(0.62,0.58,0.50), c)*(0.92+0.1*nS.g)*(1.0-0.25*max(dlLine(uv.x,0.5,0.006),dlLine(uv.y,0.5,0.006))); ro = 0.35; refl = 0.35; } // checker tiles
  else if(m==23){ vec4 v = texture2D(uNoise, uv*0.11), v2 = texture2D(uNoise, uv*0.5+v.rg*0.4); float ve = smoothstep(0.06,0.0,abs(v2.r-0.5)); vec2 t = floor(uv/1.2); float c = mod(t.x+t.y,2.0); col = mix(base, base*vec3(0.62,0.56,0.52), c*0.75); col = mix(col, col*1.35, ve*0.6)*(1.0-0.2*max(dlLine(uv.x,1.2,0.006),dlLine(uv.y,1.2,0.006))); ro = 0.25; refl = 0.55; } // marble
  else if(m==24){ vec4 f = texture2D(uAgg, uv*0.9); float pt = smoothstep(0.30,0.34,length(fract(uv/0.8)-0.5)); col = base*(0.86+0.2*f.b)*mix(1.25,1.0,pt); } // carpet
  else if(m==25){ col = base*(0.95+0.08*nS.g); float s = smoothstep(-0.02,0.02,abs(fract(uv.x/0.34)-0.5)-0.25); col *= 1.0-0.10*s; if(uv.y < 0.95) col = mix(vec3(0.60,0.53,0.42), base*0.7, 0.25)*(1.0-0.3*dlLine(uv.x,0.68,0.02)); if(abs(uv.y-0.97)<0.035) col = vec3(0.70,0.63,0.50); } // wallpaper over panelling
  else if(m==26){ vec2 t = floor(uv/0.2); col = base*(0.92+0.12*dlHash2(t))*(1.0-0.35*max(dlLine(uv.x,0.2,0.006),dlLine(uv.y,0.2,0.006))); ro = 0.25; refl = 0.3; } // small tiles
  else if(m==27){ float c = abs(sin(uv.x*9.0)); col = base*(0.45+0.75*c); ro = 0.9; }  // curtain folds
  else if(m==28){ refl = 1.0; ro = 0.05; col = vec3(0.05,0.06,0.06); em = inn*uIn*(0.16+0.16*smoothstep(0.02,0.0,abs(fract((uv.x+uv.y*0.5)*0.45)-0.5)-0.16)*0.6+0.05*sin(uv.y*1.7)); } // mirror
  else if(m==29){ em = base*1.15; }  // screens, signs always on
  else if(m==33){ float u = uv.x - uBelt; float sl = fract(u/0.42); col = base*(0.75+0.35*nS.g)*(1.0-0.55*(1.0-smoothstep(0.0,0.05,min(sl,1.0-sl)))); if(fract(u/2.1) < 0.045) col = vec3(0.70,0.50,0.10); if(abs(uv.y-0.44)>0.41) col *= 0.6; ro = 0.6; } // conveyor
  else if(m==30){ float b = smoothstep(0.35,0.5,texture2D(uNoise, uv*0.35).r); col = base*(0.6+0.6*b)*(0.8+0.4*nS.b); bump=(nS.gb-0.5)*1.6; } // rock
  else if(m==31){ vec2 b = vec2(uv.x/1.1, uv.y/0.42); float row = floor(b.y); b.x += 0.5*mod(row,2.0)+0.2*dlHash(row); col = base*(0.78+0.36*dlHash2(vec2(floor(b.x),row)))*(0.8+0.36*nS.g)*(0.85+0.25*nL.r); col *= 1.0-0.5*max(dlLine(b.x*1.1,1.1,0.02), dlLine(uv.y,0.42,0.02)); float ms = smoothstep(0.55,0.75,texture2D(uNoise, uv*0.12+0.4).g); col = mix(col, col*vec3(0.75,1.0,0.55), ms*0.5); } // ashlar with moss
  else { col = base*(0.92+0.13*nS.g); }
  if(m==9 || m==8 || m==10){ // fallen leaves close by
    if(dist < 26.0){ vec2 lq = dlW.xz*1.7; vec2 li = floor(lq), lf = fract(lq)-0.5; float lh = dlHash2(li+11.0), dens = smoothstep(0.42,0.80,texture2D(uNoise, dlW.xz*0.031).r); if(lh < 0.05+0.30*dens){ float la = lh*400.0, ca = cos(la), sa = sin(la); vec2 lo = lf-(vec2(dlHash(lh*77.0),dlHash(lh*31.0))-0.5)*0.6; lo = vec2(lo.x*ca-lo.y*sa, lo.x*sa+lo.y*ca)*vec2(9.0,15.0); float lm = 1.0-smoothstep(0.8,1.0,length(lo)+0.25*abs(lo.y)); col = mix(col, (dlHash(lh*19.0) < 0.5 ? vec3(0.62,0.30,0.05) : vec3(0.50,0.14,0.04))*(0.8+0.4*lo.x), lm*0.92*smoothstep(26.0,18.0,dist)); } } }
  if(!gl_FrontFacing && m!=12 && m!=4 && m!=27){ col = vec3(0.0); em = vec3(0.15,0.115,0.085)*mix(1.0,0.4,uNight*(1.0-inn)); refl = 0.0; ao = 0.0; }
  vec3 vdir = normalize(dlW-cameraPosition);
  float wt = inn > 0.5 ? 0.0 : uWx.y, pd = 0.0; if(wt > 0.01 && m != 13 && m != 2 && m != 3 && m != 16 && m != 29){ // rain: dark surfaces, puddles, rings
    float upw = smoothstep(0.55,0.95,dlNW.y); bool soft = m==10||m==4||m==14||m==30; col *= mix(1.0, soft ? 0.80 : 0.60, wt*(0.55+0.45*upw)); ro = mix(ro, 0.42, wt*(soft ? 0.2 : 0.7));
    if(!soft && upw > 0.01){ pd = smoothstep(0.60-0.16*wt, 0.68-0.10*wt, texture2D(uNoise, dlW.xz*0.047+0.21).g*0.75+nL.r*0.25)*smoothstep(0.1,0.7,wt)*smoothstep(0.990,0.998,dlNW.y); col *= 1.0-0.45*pd; refl = max(refl, upw*wt*(0.30+0.70*pd)); rN = normalize(vec3((nS.g-0.5)*0.22*(1.0-pd), 1.0, (nS.b-0.5)*0.22*(1.0-pd)));
      if(uWx.x > 0.02 && dist < 24.0){ vec2 rq = dlW.xz*2.4, ri = floor(rq), rf = fract(rq)-0.5; float rt = fract(uTime*1.5+dlHash2(ri)), rh = dlHash2(ri+floor(uTime*1.5+dlHash2(ri))*3.7); vec2 ro2 = (vec2(rh, dlHash(rh*91.0))-0.5)*0.5; float rl = length(rf-ro2), ring = smoothstep(0.05,0.0,abs(rl-rt*0.34))*(1.0-rt)*step(rh,uWx.x*0.9+0.1); rN = normalize(rN + vec3((rf-ro2)/max(rl,0.02),0.0).xzy*ring*0.5*smoothstep(24.0,10.0,dist)); em += vec3(0.10,0.11,0.12)*ring*(1.0-0.7*uNight)*smoothstep(24.0,8.0,dist); } } }
  if(refl>0.0){ vec3 r = reflect(vdir, rN); r.y = abs(r.y); float fz = 0.10+0.90*pow(1.0-max(dot(-vdir,rN),0.0),4.0);
    if(inn > 0.5) em += uIn*uInK*mix(0.10,1.0,uHall.x)*(m==5 ? base*(0.15+1.5*smoothstep(-0.2,0.9,r.y+0.35*(texture2D(uNoise,r.xz*0.35+r.y).g-0.5)))+vec3(0.5)*pow(max(r.y,0.0),14.0) : vec3(0.22)*fz*(0.4+1.4*smoothstep(0.1,0.8,r.y)))*refl; else {
    vec3 sk = dlSky(r, 1.0); float hz = smoothstep(0.02,0.22, r.y + (texture2D(uNoise, vec2(atan(r.x,r.z)*0.9,0.3)).g-0.5)*0.22); sk = mix(mix(vec3(0.20,0.17,0.15),vec3(0.02,0.022,0.035),uNight), sk, hz);
    em += sk*fz*refl*(m==13?1.0:0.95)*mix(0.35,1.0,ao); if(m==13) em += uLampC*uLampK*min(tw.r,1.0)*0.10; else if(wt > 0.01) em += uLampC*uLampK*(min(tw.r,1.2)+tw.a*0.8)*wt*(0.05+0.22*pd)*(0.5+2.0*fz); } }
  em += col*(inn > 0.5 ? dlRoomLight(dlW, dlNW, vdir, m==5 ? 0.42 : ro < 0.6 ? 0.16 : 0.0)*ao : dlLampLight(tw, dlW, dlNW)*ao);
  dlInn = inn; dlAO = ao; dlRo = ro; dlMe = me; dlEm = em; dlBump = bump; diffuseColor.rgb = col;
}
`;
const VPARS = /* glsl */`
attribute vec4 aN, aCol; attribute vec2 aUV; attribute vec4 aB; uniform float uTime; uniform vec4 uWx;
varying vec3 dlW, dlNW; varying vec4 vCol; varying vec2 vUV; flat varying float vCode, vB, vFlag, vId, vT;
#ifdef INST
attribute vec4 iPos; attribute vec4 iRot; attribute vec4 iCol;
vec3 dlQ(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
#endif
vec3 dlP, dlN;
void dlCity(){
  float code = floor(aN.w*127.0+0.5); vCol = aCol;
#ifdef PACKED
  vec4 mt = mgT(); vec3 pos0 = mgP(); dlP = mgR(pos0, mt.w) + mt.xyz; dlN = mgR(aN.xyz, mt.w); vFlag = mod(aB.y,16.0); vUV = aUV*(aB.y > 15.5 ? 0.01 : 0.001);
#else
  vec3 pos0 = position; dlP = pos0; dlN = aN.xyz; vFlag = aB.y; vUV = aUV;
#endif
   vId = aB.x; vB = aB.w; vT = aB.z;
#ifdef INST
  dlP = dlQ(iRot, dlP*iPos.w) + iPos.xyz; dlN = dlQ(iRot, dlN); if(aB.z > 0.5) vCol.rgb *= iCol.rgb; vB += floor(iCol.a*255.0);
#endif
  if(code == 4.0){ float hh = max(pos0.y-1.2,0.0)*0.018; dlP.xz += min(hh,0.09)*(0.6+2.6*uWx.z)*vec2(sin(uTime*1.3+dlP.x*0.4+dlP.z*0.3), cos(uTime*1.1+dlP.z*0.5)); }
  if(code == 12.0 && aCol.a < 0.5){ float k = vUV.y; dlP.z += sin(uTime*4.2 - k*3.2 + dlP.x)*0.16*k*(0.6+2.0*uWx.z); dlP.y += sin(uTime*3.0-k*2.0)*0.05*k; }
  if(code == 12.0) vCol.a = 1.0; vCode = code; dlW = (modelMatrix*vec4(dlP,1.0)).xyz; dlNW = normalize((modelMatrix*vec4(dlN,0.0)).xyz);
}
`;
export function makeTownMaterial({ inst = false, cut = true, front = false, mega = false, table = null } = {}) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: front ? THREE.FrontSide : THREE.DoubleSide }); mat.userData.town = true; if (cut) mat.defines = { ...mat.defines, CUTS: 1 }; mat.shadowSide = THREE.DoubleSide;
  if (inst) mat.defines = { ...mat.defines, INST: 1 }; if (table) mat.defines = { ...mat.defines, PACKED: 1 };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared(), pick('uAgg', 'uCrack', 'uLit', 'uBld', 'uBelt'));
    if (table) Object.assign(s.uniforms, table);
    s.vertexShader = (mega ? '#undef USE_BATCHING\n#undef USE_BATCHING_COLOR\n' : '') + s.vertexShader.replace('#include <common>', `#include <common>\n${table ? MEGAV : ''}${VPARS}`).replace('#include <beginnormal_vertex>', 'dlCity(); vec3 objectNormal = dlN;').replace('#include <begin_vertex>', 'vec3 transformed = dlP;');
    s.fragmentShader = sunHook(s.fragmentShader).replace('dlFar(dlW, dlNW);', 'dlFar(dlW, dlNW)*(1.0-0.6*dlInn);')
      .replace('#include <common>', `#include <common>
      uniform sampler2D uNoise, uAgg, uCrack, uBld; uniform float uTime, uNight, uLit, uBelt;
      varying vec3 dlW, dlNW; varying vec4 vCol; varying vec2 vUV; flat varying float vCode, vB, vFlag, vId, vT; float dlAO, dlRo, dlMe, dlInn; vec3 dlEm; vec2 dlBump;
      ${UTIL}${SKY}${FOG}${FAR}${LAMP}${CUT}`)
      .replace('#include <color_fragment>', (cut ? 'if(dlCut(dlW, vFlag)) discard;\n' : '') + FRAG)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = dlRo;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = dlMe;')
      .replace('#include <normal_fragment_maps>', `if(dlBump.x != 0.0 || dlBump.y != 0.0){ vec3 a = abs(dlNW); vec3 tW = a.y>0.7 ? vec3(1.0,0.0,0.0) : normalize(vec3(dlNW.z,0.0,-dlNW.x)); vec3 T = normalize((viewMatrix*vec4(tW,0.0)).xyz), B = cross(normal,T);
        float k = 1.0/(1.0+length(fwidth(vUV))*7.0); normal = normalize(normal-(T*dlBump.x+B*dlBump.y)*k*0.7); }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += dlEm;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= dlAO*(1.0-0.75*dlInn); reflectedLight.indirectSpecular *= dlAO*dlAO;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = dlFog(min(gl_FragColor.rgb, vec3(7.0)), dlW);');
  };
  mat.customProgramCacheKey = () => 'town' + inst + cut + front + mega; return mat;
}
/** depth material for instanced town meshes */
export function makeTownDepth() {
  const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.defines = { ...d.defines, INST: 1 };
  d.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
    attribute vec4 iPos, iRot; vec3 dlQ(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }`).replace('#include <begin_vertex>', 'vec3 transformed = dlQ(iRot, position*iPos.w) + iPos.xyz;'); };
  d.customProgramCacheKey = () => 'towndepth'; return d;
}
