// The Overkill graphics level: soft shadows in four cascades, ambient occlusion with one bounce of light, contact shadows,
// shade under the canopy, temporal anti-aliasing and long views. Speed does not matter here; the other levels use none of this.
// A lit material belongs to this level when the scene has four sun shadows, so the shaders switch with the fourth light.
(function () {
  const V3 = THREE.Vector3, M4 = THREE.Matrix4, C = THREE.ShaderChunk, PH = THREE.ShaderLib.physical; const ON = '\n#if NUM_DIR_LIGHT_SHADOWS > 3\n';

  // ---- every lit material also writes its normal, the share of direct light and its own colour
  PH.fragmentShader = PH.fragmentShader.replace('#include <common>', ON + 'layout(location=1) out highp vec4 gAux; layout(location=2) out highp vec4 gAlb;\n#endif\n#include <common>').replace('#include <dithering_fragment>', '#include <dithering_fragment>' + ON + `{ vec3 kc=gl_FragColor.rgb; gl_FragColor.rgb=kc.r+kc.g+kc.b<1e6?clamp(kc,0.,900.):vec3(0.); vec3 lw=vec3(.2126,.7152,.0722); float gls=1.-material.roughness;
      float dl=dot(reflectedLight.directDiffuse+reflectedLight.directSpecular+totalEmissiveRadiance+reflectedLight.indirectSpecular*gls,lw), al=dot(reflectedLight.indirectDiffuse+reflectedLight.indirectSpecular*(1.-gls),lw);
    #ifdef FEWTAPS
      float lf=1.;
    #else
      float lf=0.;
    #endif
      gAux=vec4(clamp(normal.xy*.5+.5,0.,1.),clamp(dl/max(dl+al,1e-5),0.,1.),lf); gAlb=vec4(sqrt(clamp(diffuseColor.rgb,0.,1.)),lf); }
  #endif`);
  // the same outputs for hand-written materials: glass and ghosts keep what is behind them
  const KEEP = ON + 'layout(location=1) out highp vec4 gAux; layout(location=2) out highp vec4 gAlb;\n#endif\n', keep = v => ON + `gAux=vec4(${v}); gAlb=vec4(${v});\n#endif\n`;

  // ---- soft shadows: the edge widens with the distance to whatever casts the shadow
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace('float texture2DCompare(', `
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 3
  #ifdef FEWTAPS
  #define BTAPS 8
  #define STAPS 14
  #else
  #define BTAPS 16
  #define STAPS 32
  #endif
  float smZ(sampler2D m, vec2 uv){ return unpackRGBAToDepth(textureLod(m,uv,0.)); }
  vec2 disk(float i, float n, float rot){ float a=i*2.39996+rot; return vec2(cos(a),sin(a))*sqrt((i+.5)/n); }
  float soft(sampler2D m, vec3 c, vec3 dx, vec3 dy, float span, float range, float rot){
    float uvm=1./(2.*span), tex=2.*span/4096.; vec2 g=vec2(0.); float b=(.012+tex*1.6)/range;
    #ifdef FEWTAPS
    b+=.05/range;
    #else
    float det=dx.x*dy.y-dx.y*dy.x; if(abs(det)>1e-14) g=vec2(dy.y*dx.z-dx.y*dy.z,dx.x*dy.z-dy.x*dx.z)/det; g*=min(1.,6.*2.*span/range/max(length(g),1e-9)); // follow the slope of the lit surface
    #endif
    float sr=max(.9,tex*3.)*uvm, bs=0., bn=0.;
    for(int i=0;i<BTAPS;i++){ vec2 o=disk(float(i),float(BTAPS),rot)*sr; float z=smZ(m,c.xy+o); if(z<c.z-b+min(dot(g,o),0.)-abs(dot(g,o))*.15){ bs+=z; bn+=1.; } }
    if(bn<.5) return 1.; float d=(c.z-bs/bn)*range; float r=clamp(d*.0075,tex*1.2,1.1)*uvm; float s=0.;
    for(int i=0;i<STAPS;i++){ vec2 o=disk(float(i),float(STAPS),rot+1.7)*r; s+=step(c.z-b+dot(g,o)-abs(dot(g,o))*.1,smZ(m,c.xy+o)); } return s/float(STAPS); }
  float csm(){ float rot=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy+directionalLights[3].color.r*5.588238,vec2(.06711056,.00583715)))); float w=1., s=0.;
    #define CASC(i) { vec3 c=vDirectionalShadowCoord[i].xyz, dx=dFdx(c), dy=dFdy(c); vec3 e=abs(c-.5); float m=max(max(e.x,e.y),e.z); if(w>.004&&m<.49){ float k=w*(1.-smoothstep(.43,.485,m)); if(k>.002){ s+=k*soft(directionalShadowMap[i],c,dx,dy,directionalLightShadows[i].shadowRadius,directionalLightShadows[i].shadowBias,rot); w-=k; } } }
    CASC(0) CASC(1) CASC(2) CASC(3)
    return s+w; }
  #endif
  float texture2DCompare(`);

  // ---- full-screen passes
  const VIEW = `uniform sampler2D tAux; uniform vec3 uR,uU,uF; uniform float uPh,uPx;
    vec3 nrm(vec4 a){ vec2 n=a.xy*2.-1.; return normalize(uR*n.x+uU*n.y-uF*sqrt(max(1.-dot(n,n),0.))); }`;
  // occlusion and one bounce from what is on the screen; 32 sectors per slice let light pass behind thin things such as grass and twigs
  const GI = VIEW + `uniform sampler2D tIn;
    uint fan(float a,float b){ if(b<=a) return 0u; uint s=uint(clamp(floor(a*32.),0.,31.)), n=uint(clamp(ceil((b-a)*32.),0.,32.)); return (n>=32u?0xffffffffu:((1u<<n)-1u))<<s; }
    float bits(uint v){ v=v-((v>>1)&0x55555555u); v=(v&0x33333333u)+((v>>2)&0x33333333u); v=(v+(v>>4))&0x0f0f0f0fu; return float((v*0x01010101u)>>24); }
    void main(){ float d=TL(tDepth,vUv).r; if(d>=1.){ gl_FragColor=vec4(0.,0.,0.,1.); return; } vec3 P=wpos(vUv,d)-uCam; float D=length(P); vec3 V=-P/D, N=nrm(TL(tAux,vUv)); if(dot(N,V)<.02) N=normalize(N+V*(.04-dot(N,V)));
      float R=clamp(D*.10,1.1,11.), r=min(R*uPx/D,uRes.y*.32), th=.22+D*.012; float n1=ign(gl_FragCoord.xy+5.588238*uPh), n2=ign(gl_FragCoord.yx+41.+3.21*uPh); float vis=0.; vec3 gi=vec3(0.);
      for(int s=0;s<4;s++){ float ph=(float(s)+n1)*.7853982; vec2 om=vec2(cos(ph),sin(ph)); vec3 W=uR*om.x+uU*om.y, T=normalize(W-V*dot(W,V)), S=normalize(cross(W,V)), Q=N-S*dot(N,S); float na=(dot(Q,T)<0.?-1.:1.)*acos(clamp(dot(Q,V)/max(length(Q),1e-4),-1.,1.)); uint occ=0u;
        for(int k=0;k<2;k++){ float sg=k==0?1.:-1.; for(int j=0;j<10;j++){ float t=(float(j)+n2)*.1; vec2 uv=vUv+om*sg*(t*t*r+1.)/uRes; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break; float ds=TL(tDepth,uv).r; if(ds>=1.) continue; vec3 q=wpos(uv,ds)-uCam-P; float l=length(q); if(l>R*mix(.7,1.7,fract(n1*7.+float(j)*.37))||l<1e-4) continue; vec3 f=q/l;
          float a0=(sg*acos(clamp(dot(f,V),-1.,1.))-na)*.3183099+.5, a1=(sg*acos(clamp(dot(normalize(q-V*th),V),-1.,1.))-na)*.3183099+.5; uint m=fan(clamp(min(a0,a1),0.,1.),clamp(max(a0,a1),0.,1.)), nb=m&~occ; occ|=m;
          if(nb!=0u){ float c=dot(N,f); if(c>.02){ vec3 Ns=nrm(TL(tAux,uv)); gi+=min(TL(tIn,uv).rgb,vec3(6.))*bits(nb)*.0981748*c*sqrt(1.-c*c)*clamp(dot(Ns,-f)*.8+.35,0.,1.); } } } }
        vis+=1.-bits(occ)*.03125; }
      gl_FragColor=vec4(gi*.25,vis*.25); }`;
  const GIBLUR = VIEW + `uniform sampler2D tIn; void main(){ float d=TL(tDepth,vUv).r; if(d>=1.){ gl_FragColor=vec4(0.,0.,0.,1.); return; } float z=distance(wpos(vUv,d),uCam); vec3 N=nrm(TL(tAux,vUv)); vec4 s=vec4(0.); float w=0.; float a=ign(gl_FragCoord.xy+5.588238*uPh)*6.2832;
      for(int i=0;i<20;i++){ float f=float(i); vec2 o=vec2(cos(f*2.39996+a),sin(f*2.39996+a))*sqrt((f+.5)/20.)*6.5; vec2 uv=vUv+o/uRes; float dd=distance(wpos(uv,TL(tDepth,uv).r),uCam); float k=exp(-abs(dd-z)*14./max(z*.12,.35))*pow(max(dot(nrm(TL(tAux,uv)),N),0.),6.)*exp(-dot(o,o)*.03)+1e-5; s+=TL(tIn,uv)*k; w+=k; } gl_FragColor=s/w; }`;
  // short rays towards the sun catch the shadows that are too small for the shadow maps
  const CONTACT = VIEW + `uniform vec3 uSun; uniform mat4 uVP; void main(){ float d=TL(tDepth,vUv).r; if(d>=1.){ gl_FragColor=vec4(1.); return; } vec4 ax=TL(tAux,vUv); vec3 p=wpos(vUv,d), N=nrm(ax); float nl=smoothstep(-.02,.12,dot(N,uSun)); if(nl<=0.){ gl_FragColor=vec4(1.); return; } float D=distance(p,uCam); float L=clamp(D*.022,.18,9.); p+=N*(.006+D*.0012); float j=ign(gl_FragCoord.xy+5.588238*uPh+13.); float o=0.;
      for(int i=0;i<20;i++){ float t=(float(i)+j)/20.; t=t*(.35+.65*t); vec3 q=p+uSun*t*L; vec4 h=uVP*vec4(q,1.); if(h.w<.1) break; vec2 uv=h.xy/h.w*.5+.5; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) break; float dz=TL(tDepth,uv).r; if(dz>=1.) continue; float g=distance(q,uCam)-distance(wpos(uv,dz),uCam); if(g>.004+D*.0010&&g<.05+L*.35){ o=1.-smoothstep(.55,1.,t); break; } }
      gl_FragColor=vec4(vec3(1.-o*nl*mix(.92,.45,ax.w)),1.); }`;
  const VOL = `uniform sampler2D tS1,tS2,tS3; uniform mat4 mS1,mS2,mS3; uniform vec3 uSunCol,uSun; uniform float volA,fogH,uPh; float up(vec4 v){ return dot(v,vec4(255./256./(256.*256.*256.),255./256./(256.*256.),255./256./256.,255./256.)); } bool in1(vec3 c){ return all(lessThan(abs(c-.5),vec3(.495))); }
    void main(){ float d=TL(tDepth,vUv).r; vec3 ray=wpos(vUv,d)-uCam; float D=length(ray); vec3 rd=ray/D; float T=min(d>=1.?900.:D,900.); float j=ign(gl_FragCoord.xy+5.588238*uPh); float acc=0.; const int N=56; for(int i=0;i<N;i++){ float f=(float(i)+j)/float(N); float t=T*f*f, dt=T*2.*f/float(N); vec3 q=uCam+rd*t; vec3 c=(mS1*vec4(q,1.)).xyz; float s=1.; if(in1(c)) s=step(c.z-.0006,up(TL(tS1,c.xy))); else { c=(mS2*vec4(q,1.)).xyz; if(in1(c)) s=step(c.z-.001,up(TL(tS2,c.xy))); else { c=(mS3*vec4(q,1.)).xyz; if(in1(c)) s=step(c.z-.001,up(TL(tS3,c.xy))); } } acc+=s*dt*exp(-max(q.y-108.,0.)*fogH*.9)*exp(-t*.0062); }
      float cs=dot(rd,uSun); float ph=.05+.60*pow(max(cs*.5+.5,0.),6.)+.30*pow(max(cs,0.),22.); gl_FragColor=vec4(uSunCol*acc*volA*ph*.7,1.); }`;
  const TAA = `uniform sampler2D tIn,tHis; uniform mat4 uCur,uPrevVP,uCarInv,uCarPrev; uniform float uK;
    vec3 enc(vec3 c){ c=max(c,0.); c/=1.+max(c.r,max(c.g,c.b)); return vec3(dot(c,vec3(.25,.5,.25)),c.r-c.b,c.g-(c.r+c.b)*.5); } vec3 dec(vec3 y){ float t=y.x-y.z*.5; float g=y.z+t, b=t-y.y*.5; vec3 c=max(vec3(b+y.y,g,b),0.); return c/max(1.-max(c.r,max(c.g,c.b)),.002); }
    float inCar(vec3 p){ vec3 q=(uCarInv*vec4(p,1.)).xyz; return step(abs(q.x),1.08)*step(abs(q.z),2.35)*step(-.52,q.y)*step(q.y,1.45); }
    vec3 his(vec2 uv){ vec2 s=uv*uRes, c=floor(s-.5)+.5, f=s-c; vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f), w=w1+w2; vec2 a=(c-1.)/uRes, b=(c+w2/w)/uRes, e=(c+2.)/uRes; vec4 r=vec4(TL(tHis,vec2(b.x,a.y)).rgb,1.)*w.x*w0.y+vec4(TL(tHis,vec2(a.x,b.y)).rgb,1.)*w0.x*w.y+vec4(TL(tHis,b).rgb,1.)*w.x*w.y+vec4(TL(tHis,vec2(e.x,b.y)).rgb,1.)*w3.x*w.y+vec4(TL(tHis,vec2(b.x,e.y)).rgb,1.)*w.x*w3.y; return clamp(r.rgb/r.a,0.,900.); }
    void main(){ vec3 cur=clamp(TL(tIn,vUv).rgb,0.,900.); if(uK>=1.){ gl_FragColor=vec4(cur,1.); return; } vec2 px=1./uRes, o=vec2(0.); float dm=1.; vec3 m1=vec3(0.), m2=vec3(0.); for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 e=vec2(i,j)*px; float d=TL(tDepth,vUv+e).r; if(d<dm){ dm=d; o=e; } vec3 c=enc(TL(tIn,vUv+e).rgb); m1+=c; m2+=c*c; }
      vec3 p=wpos(vUv+o,dm); float ic=inCar(p); vec3 q=ic>.5?(uCarPrev*(uCarInv*vec4(p,1.))).xyz:p; vec4 a=uCur*vec4(p,1.), b=uPrevVP*vec4(q,1.); vec2 v=(a.xy/a.w-b.xy/b.w)*.5, h=vUv-v; vec3 y=enc(cur); if(b.w<=0.||h.x<0.||h.y<0.||h.x>1.||h.y>1.){ gl_FragColor=vec4(cur,1.); return; }
      m1/=9.; vec3 sg=sqrt(max(m2/9.-m1*m1,0.))*1.15+.0008; vec3 hy=enc(his(h)), dl=hy-m1, u=abs(dl/sg); float k=max(u.x,max(u.y,u.z)); if(k>1.) hy=m1+dl/k; float sp=length(v*uRes); gl_FragColor=vec4(dec(mix(hy,y,mix(uK,.22,clamp(sp/36.,0.,1.)))),1.); }`;

  // what the scene pass of this level adds when everything is put together
  const COMP = `uniform sampler2D tAux,tAlb,tCon,tCan; uniform vec4 uCB; uniform float uCan;
    // open sky left under and beside the trees, from a map of crown tops and their cover
    float shade(vec3 p){ if(uCan<.5) return 1.; vec2 uv=(p.xz-uCB.xy)*uCB.zw; if(uv.x<0.||uv.y<0.||uv.x>1.||uv.y>1.) return 1.; float o=0.; for(int i=0;i<3;i++){ vec4 c=textureLod(tCan,uv,i==0?.6:i==1?2.4:3.8); if(c.r<.004) continue; float top=c.g/c.r; o+=min(c.r*1.25,1.)*smoothstep(-1.5,9.,top-p.y)*(i==0?.30:i==1?.40:.30); } return 1.-o*.64; }`;
  const LIGHT = `if(!sky){ vec4 ax=TL(tAux,vUv), g=TL(tAO,vUv); vec4 g0=TL(tAlb,vUv); vec3 al=g0.rgb*g0.rgb; float ao=clamp(g.a*1.04,0.,1.); vec3 m=max(vec3(ao),((ao*(2.0404*al-.3324)-4.7951*al+.6417)*ao+2.7552*al+.6903)*ao); float cs=TL(tCon,vUv).r; 
    #ifdef NIGHT
    cs=1.;
    #endif
    float lf=g0.a; vec3 amb=mix(m*mix(ao,1.,.5),vec3(mix(ao,1.,.35)),lf)*mix(1.,shade(p),mix(.8,.2,lf)); col=col*(ax.z*cs*mix(ao,1.,mix(.72,.9,lf))+(1.-ax.z)*amb)+g.rgb*al*.9; }`;

  // clear air: far hills turn blue a little at a time instead of vanishing into one colour
  const AIR = `vec3 ex=exp(-f*vec3(.24,.32,.46)); if(sky) ex=mix(vec3(1.),ex,.55*smoothstep(.22,-.02,rd.y)); col=col*ex+fc*(1.-ex);`;

  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  class Overkill {
    constructor(g) { // g: the renderer in gfx.js
      this.g = g; this.n = 0; const n = () => ({ value: null }), U = GFX.U; const view = (this.view = { tAux: n(), uR: { value: new V3() }, uU: { value: new V3() }, uF: { value: new V3() }, uPh: { value: 0 }, uPx: { value: 1 } }); this.cur = new M4(); this.proj = new M4();
      this.gi = g.mat(GI, { ...view, tIn: n() }); this.giBlur = g.mat(GIBLUR, { ...view, tIn: n() }); this.con = g.mat(CONTACT, { ...view, uSun: U.uSun, uVP: { value: g.vp } });
      this.vol = g.mat(VOL, { tS1: n(), tS2: n(), tS3: n(), mS1: n(), mS2: n(), mS3: n(), uSunCol: U.uSunCol, uSun: U.uSun, volA: { value: 0 }, fogH: g.u.fogH, uPh: view.uPh });
      this.taa = g.mat(TAA, { tIn: n(), tHis: n(), uCur: { value: this.cur }, uPrevVP: { value: g.prevVP }, uCarInv: { value: new M4() }, uCarPrev: { value: g.carPrev }, uK: { value: 1 } });
      this.mats = [this.gi, this.giBlur, this.con, this.vol, this.taa]; this.can = { tCan: n(), uCB: { value: new THREE.Vector4() }, uCan: { value: 0 } };
    }
    targets(w, h, mk) { const B = THREE.UnsignedByteType; this.free(); this.rt = [mk(w, h), mk(w, h), mk(w, h, { type: B }), mk(w >> 1, h >> 1), mk(w, h), mk(w, h)]; [this.r1, this.r2, this.rc, this.rv, this.hA, this.hB] = this.rt; this.cut = true; }
    free() { if (this.rt) for (const t of this.rt) t.dispose(); this.rt = null; }
    // a different part of each pixel every frame; the history adds them up
    begin(c) { const g = this.g, i = (this.n = (this.n + 1) % 32) + 1, e = c.projectionMatrix.elements, v = this.view; this.proj.copy(c.projectionMatrix); this.cur.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); e[8] += (halton(i, 2) * 2 - 1) / g.w; e[9] += (halton(i, 3) * 2 - 1) / g.h; v.uPh.value = this.n; v.uPx.value = g.h / 2 / Math.tan((c.fov * Math.PI) / 360); c.matrixWorld.extractBasis(v.uR.value, v.uU.value, v.uF.value); v.uF.value.negate(); g.sun[3].color.setRGB(this.n, 0, 0); g.sun[3].intensity = 1; }
    end(c) { c.projectionMatrix.copy(this.proj); }
    light() { const g = this.g, T = g.rt.texture; this.view.tAux.value = T[1]; g.pass(this.gi, this.r1, { tIn: T[0] }); g.pass(this.giBlur, this.r2, { tIn: this.r1.texture }); g.pass(this.con, this.rc, {}); }
    rays(amt) { const g = this.g, s = [1, 2, 3].map(i => g.sun[i].shadow); if (s.some(q => !q.map)) return; g.pass(this.vol, this.rv, { tS1: s[0].map.texture, tS2: s[1].map.texture, tS3: s[2].map.texture, mS1: s[0].matrix, mS2: s[1].matrix, mS3: s[2].matrix, volA: amt }); }
    smooth(src) { const g = this.g; this.taa.uniforms.uCarInv.value.copy(g.carM).invert(); g.pass(this.taa, this.hB, { tIn: src.texture, tHis: this.hA.texture, uK: this.cut ? 1 : 0.07 }); this.cut = false; const t = this.hA; this.hA = this.hB; this.hB = t; return this.hA; }
    // crown tops and cover seen from above, 2 m cells with mip levels, from the planted trees
    canopy(w) {
      const t = w.t, G = 2, W = Math.ceil(t.gw / G), H = Math.ceil(t.gh / G), R = new Float32Array(W * H), Y = new Float32Array(W * H); w.sc.forEach((s, k) => { const I = w.trees[k].info; for (const q of s.list) for (let i = 0; i < q.d.length; i += 8) { const S = q.d[i + 3], r = I.w * S * 0.34, top = q.d[i + 1] + I.h * S * 0.9, cx = (q.d[i] - t.gx0) / G, cz = (q.d[i + 2] - t.gz0) / G, e = r / G; for (let z = Math.max(0, Math.floor(cz - e)); z <= Math.min(H - 1, cz + e); z++) for (let x = Math.max(0, Math.floor(cx - e)); x <= Math.min(W - 1, cx + e); x++) { const f = 1 - Math.hypot(x + 0.5 - cx, z + 0.5 - cz) / (e + 0.7); if (f <= 0) continue; const o = z * W + x; R[o] = Math.max(R[o], Math.min(1, f * 1.8)); Y[o] = Math.max(Y[o], top); } } });
      const d = new Uint16Array(W * H * 4), hf = THREE.DataUtils.toHalfFloat; for (let i = 0; i < W * H; i++) { d[i * 4] = hf(R[i]); d[i * 4 + 1] = hf(R[i] * Y[i]); d[i * 4 + 3] = 15360; } const x = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); x.magFilter = THREE.LinearFilter; x.minFilter = THREE.LinearMipmapLinearFilter; x.generateMipmaps = true; x.needsUpdate = true; if (this.can.tCan.value) this.can.tCan.value.dispose(); this.can.tCan.value = x; this.can.uCB.value.set(t.gx0, t.gz0, 1 / (W * G), 1 / (H * G)); this.can.uCan.value = 1;
    }
  }
  window.OverkillLib = { Overkill, KEEP, keep, COMP, LIGHT, AIR, SPAN: [15, 58, 210, 900], RANGE: [700, 700, 900, 2600] };
})();
