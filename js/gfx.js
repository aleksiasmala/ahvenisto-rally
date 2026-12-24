// Renderer: HDR scene with MSAA, three or four shadow cascades and a hand-written post chain. The heavier passes are in overkill.js, the settings in look.js.
(function () {
  const V3 = THREE.Vector3, M4 = THREE.Matrix4;
  // ---- shared shader pieces -------------------------------------------------------------
  const U = { // uniforms shared by every custom material
    uTime: { value: 0 }, uSun: { value: new V3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uWet: { value: 0 }, uSnow: { value: 0 }, uRoad: { value: 0 }, uWind: { value: 1 },
    tNoise: { value: null }, tA: { value: null }, tN: { value: null }, uDirt: { value: 0 }, uLeaf: { value: new THREE.Color(1, 1, 1) }, uGrass: { value: new THREE.Color(1, 1, 1) }, uCarP: { value: new V3(0, -99, 0) }
  };
  const NOISE = `uniform sampler2D tNoise; float vn(vec2 p){return texture2D(tNoise,p/256.).r;} float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;

  // three lights the scene with one sun split over three cascades: the light is added once and shadowed by the finest map that covers the point
  const C = THREE.ShaderChunk; const a = C.lights_fragment_begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), endTok = '#pragma unroll_loop_end\n#endif', b = C.lights_fragment_begin.indexOf(endTok, a) + endTok.length;
  C.lights_fragment_begin = C.lights_fragment_begin.slice(0, a) + `#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  { DirectionalLight directionalLight = directionalLights[0]; getDirectionalLightInfo( directionalLight, directLight );
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2
    if( receiveShadow ) directLight.color *= csm();
  #endif
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); }
  #endif` + C.lights_fragment_begin.slice(b);
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace('float texture2DCompare(', `
  #ifdef FEWTAPS
  #define PTAPS 5
  #else
  #define PTAPS 14
  #endif
  float cmp1(sampler2D m, vec2 uv, float z){ return step(z, unpackRGBAToDepth(textureLod(m, uv, 0.))); }
  float pcf(sampler2D m, vec3 c, float r, float rot){ float s=0.; for(int i=0;i<PTAPS;i++){ float f=float(i)+.5; float a=f*2.39996+rot; s+=cmp1(m,c.xy+vec2(cos(a),sin(a))*sqrt(f/float(PTAPS))*r,c.z);} return s/float(PTAPS); }
  #if defined( USE_SHADOWMAP ) && !defined( SOFT ) && NUM_DIR_LIGHT_SHADOWS > 3
  float csm(){ float rot=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); float w=1., s=0.;
    #define CASC(i,b,r) { vec3 c=vDirectionalShadowCoord[i].xyz, e=abs(c-.5); float m=max(max(e.x,e.y),e.z); if(w>.004&&m<.49){ float k=w*(1.-smoothstep(.42,.49,m)); s+=k*pcf(directionalShadowMap[i],c-vec3(0,0,b),r,rot); w-=k; } }
    CASC(0,.0006,.0013) CASC(1,.0008,.0011) CASC(2,.0012,.0009) CASC(3,.0012,.0008)
    return s+w; }
  #endif
  #if defined( USE_SHADOWMAP ) && !defined( SOFT ) && NUM_DIR_LIGHT_SHADOWS == 3
  float csm(){ float rot=6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 c0=vDirectionalShadowCoord[0].xyz, c1=vDirectionalShadowCoord[1].xyz, c2=vDirectionalShadowCoord[2].xyz;
    vec3 e0=abs(c0-.5), e1=abs(c1-.5), e2=abs(c2-.5); float m0=max(max(e0.x,e0.y),e0.z), m1=max(max(e1.x,e1.y),e1.z), m2=max(max(e2.x,e2.y),e2.z);
    float s=1.; if(m0<.49){ s=pcf(directionalShadowMap[0],c0-vec3(0,0,.0006),.0013,rot); if(m0>.42) s=mix(s,pcf(directionalShadowMap[1],c1-vec3(0,0,.0008),.0011,rot),(m0-.42)/.07); }
    else if(m1<.49){ s=pcf(directionalShadowMap[1],c1-vec3(0,0,.0008),.0011,rot); if(m1>.42) s=mix(s,pcf(directionalShadowMap[2],c2-vec3(0,0,.0012),.0009,rot),(m1-.42)/.07); }
    else if(m2<.49) s=mix(pcf(directionalShadowMap[2],c2-vec3(0,0,.0012),.0009,rot),1.,smoothstep(.42,.49,m2));
    return s; }
  #endif
  float texture2DCompare(`);
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace('shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );', 'shadow = pcf( shadowMap, shadowCoord.xyz, 2.2/shadowMapSize.x, 6.2832*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) );');

  const VS = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
  const COMMON = `#define TL(s,u) textureLod(s,u,0.)
precision highp float; precision highp sampler2D; varying vec2 vUv; uniform vec2 uRes; uniform sampler2D tDepth; uniform mat4 uInvVP; uniform vec3 uCam; uniform float uTime;
  float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  vec3 wpos(vec2 uv,float d){ vec4 p=uInvVP*vec4(vec3(uv,d)*2.-1.,1.); return p.xyz/p.w; }`;

  class Gfx {
    constructor(canvas) {
      const r = (this.r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' })); r.debug.checkShaderErrors = !!window.__manual;
      r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.BasicShadowMap; r.autoClear = false; r.info.autoReset = false;
      this.scene = new THREE.Scene(); this.scene.matrixAutoUpdate = false; this.fx = new THREE.Scene(); this.late = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(60, 1.6, 0.12, 3200); this.scale = 1; this.prevVP = new M4(); this.vp = new M4(); this.invVP = new M4(); this.carM = new M4(); this.carPrev = new M4(); this.blur = 1; this.dof = 0; this.focus = 8;
      this.qs = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); this.qs.frustumCulled = false; this.qscene = new THREE.Scene(); this.qscene.add(this.qs); this.qcam = new THREE.Camera(); this.lights(); this.passes(); this.noiseTex(); this.ovk = new OverkillLib.Overkill(this); Object.assign(this.comp.uniforms, this.ovk.can);
    }
    noiseTex() { const n = 256, d = new Uint8Array(n * n * 4); const f = (x, y, p) => { const i = Math.floor(x), j = Math.floor(y), h = TrackLib.hash; let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const m = (a) => ((a % p) + p) % p; const L = TrackLib.lerp; return L(L(h(m(i), m(j) + p * 7), h(m(i + 1), m(j) + p * 7), u), L(h(m(i), m(j + 1) + p * 7), h(m(i + 1), m(j + 1) + p * 7), u), v); };
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = (y * n + x) * 4, u = x / n, v = y / n; const fb = (p) => f(u * p, v * p, p) * 0.5 + f(u * p * 2, v * p * 2, p * 2) * 0.27 + f(u * p * 4, v * p * 4, p * 4) * 0.15 + f(u * p * 8, v * p * 8, p * 8) * 0.08; d[o] = fb(8) * 255; d[o + 1] = fb(16) * 255; d[o + 2] = fb(32) * 255; d[o + 3] = TrackLib.hash(x, y) * 255; }
      const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; U.tNoise.value = t; }
    lights() { this.sun = [];
      const h = (this.head = new THREE.SpotLight(0xffffff, 0, 150, 0.62, 0.5, 1.6)); h.castShadow = true; h.shadow.mapSize.set(1024, 1024); h.shadow.camera.near = 0.6; h.shadow.camera.far = 90; h.shadow.bias = -0.0015; this.scene.add(h, h.target); this.lamps = []; for (let i = 0; i < 3; i++) { const p = new THREE.PointLight(0xffe2b8, 0, 46, 1.7); this.scene.add(p); this.lamps.push(p); } this.frame = 0; }
    // half width, map size and depth of each sun shadow, finest first
    cascades(span, res, range) { while (this.sun.length > span.length) { const l = this.sun.pop(); this.scene.remove(l, l.target); l.dispose(); } span.forEach((s, i) => { let l = this.sun[i]; if (!l) { l = new THREE.DirectionalLight(0xffffff, 1); l.castShadow = true; l.shadow.autoUpdate = false; this.scene.add(l, l.target); this.sun.push(l); } const q = l.shadow, c = q.camera; if (q.map) { q.map.dispose(); q.map = null; } q.mapSize.set(res[i], res[i]); c.left = c.bottom = -s; c.right = c.top = s; c.near = 1; c.far = range[i]; c.updateProjectionMatrix(); q.radius = s; q.bias = range[i]; l.span = s; l.back = range[i] > 700 ? range[i] / 2 : 330; }); this.force = true; }
    // take the settings of look.js in use. Shadows, shader variants and passes change only when their own settings do
    look(Q) {
      const was = this.Q || {}, last = Math.round(Q.shd / 1.615), n = last > 320 ? 4 : 3, sk = [last, Q.shr].join(); this.Q = Q; this.split = Q.ao > 1 || !!Q.con || !!Q.can; const D = (m, k, v) => this.def(m, k, v);
      if (this.sk !== sk) { this.sk = sk; const span = Array.from({ length: n }, (_, i) => Math.round(15 * Math.pow(last / 15, i / (n - 1)))); this.cascades(span, span.map((s, i) => (n < 4 && i > 1 && Q.shr <= 2048 ? Q.shr * 0.75 : Q.shr)), span.map(s => Math.max(700, Math.round(s * 2.9)))); }
      if (OverkillLib.variant(this.r, this.split ? 1 : 0, Q.soft)) this.force = true; FloraLib.farSpan(Q.mid ? 500 : 100);
      D(this.comp, 'SPL', this.split); D(this.comp, 'GI', Q.ao > 1); this.ovk.fine(Q.ao > 2); D(this.comp, 'CON', Q.con); D(this.comp, 'AIR', Q.air); this.fin.uniforms.uShp.value = Q.shp / 100; this.sunny();
      const late = Q.taa || this.split; if (this.wx) { (late ? this.late : this.scene).add(this.wx); D(this.wx.material, 'LATE', late); } // falling rain and snow is too quick for the smoothing over time, so it is drawn after it
    }
    sunny() { this.volOn = !this.night && this.Q.vol > 0; this.def(this.comp, 'VOL', this.volOn); }
    def(m, k, v) { if (!!m.defines[k] !== !!v) { if (v) m.defines[k] = 1; else delete m.defines[k]; m.needsUpdate = true; } }
    aimSun(center, fwd) { // cascades follow the camera, snapped to texels so shadows don't crawl
      const d = U.uSun.value; this.frame++; const F = this.frame, ok = this.Q.shu; for (let i = 0; i < this.sun.length; i++) { const l = this.sun[i], due = i === 0 || (i === 1 && (ok || F % 4 === 1)) || (i === 2 && (F % (ok ? 2 : 24) === (ok ? 1 : 3) || F < 4)) || (i === 3 && F % 16 === 4) || this.force; if (!due) continue; const o = l.span * 0.62; const p = new V3(center.x + fwd.x * o, center.y, center.z + fwd.z * o); const m = new M4().lookAt(d, new V3(), new V3(0, 1, 0)), im = m.clone().invert(); p.applyMatrix4(im); const tx = (2 * l.span) / l.shadow.mapSize.x; p.x = Math.round(p.x / tx) * tx; p.y = Math.round(p.y / tx) * tx; p.applyMatrix4(m); l.target.position.copy(p); l.position.copy(p).addScaledVector(d, l.back); l.target.updateMatrixWorld(); l.updateMatrixWorld(); l.shadow.needsUpdate = true; } this.force = false; }
    mat(fs, un = {}, defs = {}) { const m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: COMMON + fs, depthTest: false, depthWrite: false, defines: defs, uniforms: { uRes: { value: new THREE.Vector2() }, tDepth: { value: null }, uInvVP: { value: this.invVP }, uCam: { value: this.cam.position }, uTime: U.uTime, ...un } }); m.pass = true; return m; }
    passes() {
      const u = (this.u = { fogCol: { value: new THREE.Color() }, fogSun: { value: new THREE.Color() }, fogD: { value: 0.002 }, fogH: { value: 0.02 }, uSun: U.uSun, uWet: U.uWet, headP: { value: new V3() }, headD: { value: new V3() }, headI: { value: 0 }, lampP: { value: [new V3(), new V3(), new V3()] }, lampI: { value: 0 }, exposure: { value: 1 }, sat: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) }, lift: { value: new THREE.Color(0, 0, 0) }, uRain: { value: 0 }, fade: { value: 0 }, dmg: { value: 0 } });
      U.headP = this.u.headP; U.headD = this.u.headD; U.headI = this.u.headI;
      this.ao = this.mat(`uniform mat4 uVP; void main(){ float d=TL(tDepth,vUv).r; if(d>=1.){gl_FragColor=vec4(1.);return;} vec3 p=wpos(vUv,d); vec2 px=1./uRes; float dr=TL(tDepth,vUv+vec2(px.x,0)).r,dl=TL(tDepth,vUv-vec2(px.x,0)).r,dt=TL(tDepth,vUv+vec2(0,px.y)).r,db=TL(tDepth,vUv-vec2(0,px.y)).r;
        vec3 ex=abs(dr-d)<abs(dl-d)?wpos(vUv+vec2(px.x,0),dr)-p:p-wpos(vUv-vec2(px.x,0),dl); vec3 ey=abs(dt-d)<abs(db-d)?wpos(vUv+vec2(0,px.y),dt)-p:p-wpos(vUv-vec2(0,px.y),db); vec3 n=normalize(cross(ex,ey)); float D=distance(p,uCam); if(D>160.){gl_FragColor=vec4(1.);return;}
        float R=clamp(D*.07,.35,2.2); float scr=R/D*.9; float rot=ign(gl_FragCoord.xy)*6.2832; float occ=0.; const int N=12; for(int i=0;i<N;i++){ float f=(float(i)+.5)/float(N); float a=f*15.7+rot; vec2 o=vec2(cos(a),sin(a)*uRes.x/uRes.y)*scr*f; vec2 uv=vUv+o; float ds=TL(tDepth,uv).r; vec3 q=wpos(uv,ds)-p; float l=length(q); float c=max(0.,dot(n,q)/max(l,1e-4)-.08); occ+=c*smoothstep(R*1.6,R*.3,l); }
        gl_FragColor=vec4(vec3(clamp(1.-occ/float(N)*1.9,0.,1.)),1.); }`, { uVP: { value: this.vp } });
      this.aoBlur = this.mat(`uniform sampler2D tIn; void main(){ float d=TL(tDepth,vUv).r; float z=distance(wpos(vUv,d),uCam); float s=0.,w=0.; for(int j=-2;j<=1;j++)for(int i=-2;i<=1;i++){ vec2 uv=vUv+(vec2(i,j)+.5)/uRes; float dd=distance(wpos(uv,TL(tDepth,uv).r),uCam); float k=1./(1.+abs(dd-z)*8./max(z*.1,.3)); s+=TL(tIn,uv).r*k; w+=k; } gl_FragColor=vec4(vec3(s/w),1.); }`, { tIn: { value: null } });
      this.comp = this.mat(`uniform sampler2D tIn,tAO,tVol; uniform mat4 uVP; uniform vec3 fogCol,fogSun,uSun,headP,headD; uniform vec3 lampP[3]; uniform float fogD,fogH,uWet,headI,lampI;
        #ifdef SPL
        ${OverkillLib.COMP}
        #endif
        float phase(float c,float g){return (1.-g*g)/pow(1.+g*g-2.*g*c,1.5)*.08;}
        void main(){ vec4 c=TL(tIn,vUv); float d=TL(tDepth,vUv).r; vec3 p=wpos(vUv,d); vec3 ray=p-uCam; float D=length(ray); vec3 rd=ray/D; vec3 col=c.rgb; bool sky=d>=1.;
        #ifdef WET
        float refl=1.-c.a; if(!sky&&refl>.03&&D<140.){ vec3 n=normalize(cross(dFdx(p),dFdy(p))); if(n.y<0.)n=-n; if(n.y>.75){ n=normalize(mix(n,vec3(0,1,0),.55)); float nz=sin(p.x*9.+sin(p.z*7.)*2.)*.5+sin(p.z*11.+p.x*3.)*.5; n=normalize(n+vec3(nz,0.,-nz)*.006*(1.-refl)); vec3 r=reflect(rd,n); r.y=max(r.y,.02); float fr=.04+.96*pow(1.-max(dot(-rd,n),0.),4.); float t=.25+ign(gl_FragCoord.xy)*.35, st=.35; vec3 hit=vec3(0.); float ok=0.; float pt=t;
          for(int i=0;i<30;i++){ vec3 q=p+r*t; vec4 h=uVP*vec4(q,1.); if(h.w<.1)break; vec2 uv=h.xy/h.w*.5+.5; if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.)break; float dz=TL(tDepth,uv).r; float sd=distance(wpos(uv,dz),uCam), qd=distance(q,uCam); if(sd<qd&&qd-sd<st*2.2+.4&&dz<1.){ float a=pt,b=t; for(int k=0;k<5;k++){ float m=(a+b)*.5; vec4 hm=uVP*vec4(p+r*m,1.); vec2 u2=hm.xy/hm.w*.5+.5; float s2=distance(wpos(u2,TL(tDepth,u2).r),uCam); if(s2<distance(p+r*m,uCam)) b=m; else a=m; uv=u2; } vec2 e=smoothstep(vec2(0.),vec2(.12),uv)*smoothstep(vec2(0.),vec2(.12),1.-uv); hit=min(TL(tIn,uv).rgb,vec3(12.)); ok=e.x*e.y; break; } pt=t; t+=st; st*=1.17; }
          float k=ok*clamp(fr*1.5,0.,1.)*refl; col=col*(1.-k*.45)+hit*k*.8; } }
        #endif
        #ifdef SPL
        ${OverkillLib.LIGHT}
        #else
        if(!sky){ float ao=TL(tAO,vUv).r; col*=mix(ao,1.,.12); }
        #endif
        float FD=sky?900.:D; float hc=uCam.y-112.; float dy=rd.y*FD; float hh=fogH*dy; float f=fogD*exp(-fogH*hc)*FD*(abs(hh)>.001?(1.-exp(-hh))/hh:1.); float fa=1.-exp(-f); float sd=max(dot(rd,uSun),0.); vec3 fc=mix(fogCol,fogSun,.18*pow(sd,2.)+.5*pow(sd,12.));
        #ifdef AIR
        ${OverkillLib.AIR}
        #else
        if(sky) fa*=.55*smoothstep(.22,-.02,rd.y); col=mix(col,fc,fa);
        #endif
        #ifdef VOL
        col+=TL(tVol,vUv).rgb;
        #endif

        #ifdef NIGHT
        { float T=min(D,60.); float acc=0.; float j=ign(gl_FragCoord.xy+uTime*60.); for(int i=0;i<14;i++){ float t=T*(float(i)+j)/14.; vec3 q=uCam+rd*t; vec3 l=q-headP; float dl=length(l); float ca=dot(l/dl,headD); float cone=smoothstep(.86,.985,ca); acc+=cone/(1.+dl*dl*.02)*phase(dot(rd,-l/dl),.35); } col+=vec3(1.,.95,.86)*acc*T/14.*headI*.0009;
          for(int k=0;k<3;k++){ vec3 L=lampP[k]-uCam; float b=dot(L,rd); float c2=dot(L,L)-b*b; float h=sqrt(max(c2,.02)); float a=(atan((T*1.6-b)/h)+atan(b/h))/h; col+=vec3(1.,.74,.45)*a*lampI*.0019; } }
        #endif
        gl_FragColor=vec4(col,1.); }`, { tIn: { value: null }, tAO: { value: null }, tVol: { value: null }, tAux: { value: null }, tAlb: { value: null }, tCon: { value: null }, uVP: { value: this.vp }, fogCol: u.fogCol, fogSun: u.fogSun, fogD: u.fogD, fogH: u.fogH, uSun: U.uSun, uWet: U.uWet, headP: u.headP, headD: u.headD, headI: u.headI, lampP: u.lampP, lampI: u.lampI });
      const shU = (this.shU = { tS1: { value: null }, tS2: { value: null }, mS1: { value: new M4() }, mS2: { value: new M4() }, uSunCol: U.uSunCol, uSun: U.uSun, volA: { value: 0 }, fogH: u.fogH });
      this.vol = this.mat(`uniform sampler2D tS1,tS2; uniform mat4 mS1,mS2; uniform vec3 uSunCol,uSun; uniform float volA,fogH; float up(vec4 v){ return dot(v,vec4(255./256./(256.*256.*256.),255./256./(256.*256.),255./256./256.,255./256.)); }
        void main(){ float d=TL(tDepth,vUv).r; vec3 p=wpos(vUv,d); vec3 ray=p-uCam; float D=length(ray); vec3 rd=ray/D; float T=min(d>=1.?150.:D,150.); float j=ign(gl_FragCoord.xy); float acc=0.; const int N=26; float pt=0.; for(int i=0;i<N;i++){ float f=(float(i)+j)/float(N); float t=T*f*f; float dt=T*(2.*f)/float(N); vec3 q=uCam+rd*t; vec4 c=mS1*vec4(q,1.); float s=1.; if(all(lessThan(abs(c.xyz-.5),vec3(.495)))) s=step(c.z-.0012,up(TL(tS1,c.xy))); else { c=mS2*vec4(q,1.); if(all(lessThan(abs(c.xyz-.5),vec3(.495)))) s=step(c.z-.0016,up(TL(tS2,c.xy))); } acc+=s*dt*exp(-max(q.y-108.,0.)*fogH*.9)*exp(-t*.006); }
          float cs=dot(rd,uSun); float ph=.10+.62*pow(max(cs*.5+.5,0.),5.)+.22*pow(max(cs,0.),20.); gl_FragColor=vec4(uSunCol*acc*volA*ph,1.); }`, shU);
      this.volBlur = this.mat(`uniform sampler2D tIn; void main(){ float z=distance(wpos(vUv,TL(tDepth,vUv).r),uCam); vec3 s=vec3(0.); float w=0.; for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){ vec2 uv=vUv+vec2(i,j)*1.35/uRes; float dd=distance(wpos(uv,TL(tDepth,uv).r),uCam); float k=1./(1.+abs(dd-z)*4./max(z*.15,.5)); s+=TL(tIn,uv).rgb*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`, { tIn: { value: null } });
      this.lumM = this.mat(`uniform sampler2D tIn,tPrev; uniform float k; void main(){ float s=0.,w=0.; for(int j=0;j<11;j++)for(int i=0;i<16;i++){ vec2 uv=(vec2(i,j)+.5+.35*sin(vec2(i*7+j,j*5+i)+uTime*3.))/vec2(16.,11.); float g=1.-.55*abs(uv.y-.45)*2.; s+=log(1e-3+min(dot(TL(tIn,uv).rgb,vec3(.2126,.7152,.0722)),6.))*g; w+=g; } float l=s/w; float p=TL(tPrev,vec2(.5)).r; gl_FragColor=vec4(k>=1.?l:mix(p,l,k),0.,0.,1.); }`, { tIn: { value: null }, tPrev: { value: null }, k: { value: 1 } });
      this.over = this.mat(`uniform sampler2D tIn,tFx; void main(){ vec4 a=TL(tIn,vUv),b=texture2D(tFx,vUv); gl_FragColor=vec4(a.rgb*(1.-b.a)+b.rgb,1.); }`, { tIn: { value: null }, tFx: { value: null } });
      this.mb = this.mat(`uniform sampler2D tIn; uniform mat4 uPrevVP,uCarInv,uCarPrev; uniform float uAmt; uniform vec2 uDof;
        float inCar(vec3 p){ vec3 q=(uCarInv*vec4(p,1.)).xyz; return step(abs(q.x),1.08)*step(abs(q.z),2.35)*step(-.52,q.y)*step(q.y,1.45); }
        void main(){ float d=TL(tDepth,vUv).r; vec3 p=wpos(vUv,d); float ic=inCar(p); vec3 pp=ic>.5?(uCarPrev*(uCarInv*vec4(p,1.))).xyz:p; vec4 h=uPrevVP*vec4(pp,1.); vec2 v=(vUv-(h.xy/h.w*.5+.5))*uAmt; float l=length(v*vec2(uRes.x/uRes.y,1.)); if(l>.034)v*=.034/l; vec4 c=TL(tIn,vUv); float j=ign(gl_FragCoord.xy)-.5;
        #ifdef DOF
        { float D=distance(p,uCam); float coc=clamp(abs(D-uDof.x)/D*uDof.y,0.,1.)*.011; vec3 s=c.rgb; float w=1.; for(int i=0;i<28;i++){ float f=(float(i)+.5)/28.; float a=float(i)*2.39996+j*6.28; vec2 uv=vUv+vec2(cos(a)*uRes.y/uRes.x,sin(a))*sqrt(f)*coc; float D2=distance(wpos(uv,TL(tDepth,uv).r),uCam); float c2=clamp(abs(D2-uDof.x)/D2*uDof.y,0.,1.)*.011; float k=(D2>D-.3||c2>sqrt(f)*coc*.7)?1.:.0; vec3 t=min(TL(tIn,uv).rgb,vec3(14.)); s+=t*k; w+=k; } gl_FragColor=vec4(s/w,1.); return; }
        #endif
        if(l<.0008){gl_FragColor=c;return;} vec3 s=c.rgb; float w=1.; for(int i=0;i<9;i++){ float f=(float(i)+.5+j)/9.-.5; vec2 uv=vUv+v*f; float dd=TL(tDepth,uv).r; float k=1.; if(ic<.5)k=1.-inCar(wpos(uv,dd)); s+=TL(tIn,uv).rgb*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`, { tIn: { value: null }, uPrevVP: { value: this.prevVP }, uCarInv: { value: new M4() }, uCarPrev: { value: this.carPrev }, uAmt: { value: 0.5 }, uDof: { value: new THREE.Vector2(8, 1) } });
      this.rays = this.mat(`uniform sampler2D tIn; uniform vec3 sp; void main(){ vec2 dl=(sp.xy-vUv)/28.; float j=ign(gl_FragCoord.xy); vec2 uv=vUv+dl*j; vec3 s=vec3(0.); float w=1.; for(int i=0;i<28;i++){ float sk=step(1.,TL(tDepth,uv).r); s+=min(TL(tIn,uv).rgb,vec3(6.))*sk*w; w*=.955; uv+=dl; } float r=length((vUv-sp.xy)*vec2(uRes.x/uRes.y,1.)); gl_FragColor=vec4(s/28.*sp.z*exp(-r*2.2),1.); }`, { tIn: { value: null }, sp: { value: new V3() } });
      this.down = this.mat(`uniform sampler2D tIn; uniform float th; void main(){ vec2 p=1./uRes*.5; vec3 s=vec3(0.); float w=0.; for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec3 c=TL(tIn,vUv+vec2(i,j)*p*2.).rgb; float k=(i==0?2.:1.)*(j==0?2.:1.); if(th>0.){ c=min(c,vec3(40.)); float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-th)/max(l,1e-4); k/=1.+l*.25; } s+=c*k; w+=k; } gl_FragColor=vec4(s/w,1.); }`, { tIn: { value: null }, th: { value: 0 } });
      this.up = this.mat(`uniform sampler2D tIn,tHi; void main(){ vec2 p=1./uRes; vec3 s=vec3(0.); for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++) s+=TL(tIn,vUv+vec2(i,j)*p*1.4).rgb*(i==0?2.:1.)*(j==0?2.:1.)/16.; gl_FragColor=vec4(texture2D(tHi,vUv).rgb+s*.85,1.); }`, { tIn: { value: null }, tHi: { value: null } });
      this.fin = this.mat(`uniform sampler2D tIn,tBloom,tRays,tNoise,tLum; uniform float adapt,exposure,sat,uRain,fade,dmg; uniform vec3 tint,lift; uniform vec2 uOut; uniform float uShp;
        vec3 aces(vec3 v){ const mat3 a=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 b=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); v=a*v; v=(v*(v+.0245786)-.000090537)/(v*(.983729*v+.4329510)+.238081); return clamp(b*v,0.,1.); }
        void main(){ vec2 uv=vUv; vec2 q=uv-.5; float r2=dot(q,q);
        #ifdef RAIN
        { vec2 g=uv*vec2(uRes.x/uRes.y,1.)*9.; vec2 id=floor(g); vec4 n=texture2D(tNoise,(id+.5)/256.*vec2(3.,5.)); vec2 o=fract(g)-.5-(vec2(n.a,fract(n.a*7.3))-.5)*.6; float t=fract(uTime*.22+n.a*9.); float r=.13*(1.-t)*step(.52,fract(n.a*13.7))*uRain*smoothstep(.05,.3,r2*2.2); float l=length(o); if(l<r) uv-=o*(1.-l/r)*.28; }
        #endif
        vec2 px=1./uRes; float ca=r2*.0028; vec3 c; c.r=TL(tIn,uv+q*ca).r; c.g=TL(tIn,uv).g; c.b=TL(tIn,uv-q*ca).b; vec3 bl=(TL(tIn,uv+vec2(px.x,0)).rgb+TL(tIn,uv-vec2(px.x,0)).rgb+TL(tIn,uv+vec2(0,px.y)).rgb+TL(tIn,uv-vec2(0,px.y)).rgb)*.25; vec3 sh=clamp((c-bl)*.42*uShp,-.12*c*uShp,.18*c*uShp); c=max(c+sh,0.);
        c+=texture2D(tBloom,uv).rgb*.075+texture2D(tRays,uv).rgb; c*=exposure*tint*clamp(pow(.30/(exposure*exp(TL(tLum,vec2(.5)).r)+.02),adapt),.72,1.55); c*=1.-smoothstep(.1,.62,r2)*.52; c=aces(c*1.25); float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,sat); c=c+lift*(1.-c)*(1.-c); c=pow(max(c,0.),vec3(1./2.2)); c+=(ign(gl_FragCoord.xy+fract(uTime)*97.)-.5)*.018; c=mix(c,vec3(0.),fade); gl_FragColor=vec4(c,1.); }`, { tIn: { value: null }, tBloom: { value: null }, tRays: { value: null }, tNoise: U.tNoise, tLum: { value: null }, adapt: { value: 0.42 }, uShp: { value: 1 }, uOut: { value: new THREE.Vector2() }, exposure: u.exposure, sat: u.sat, tint: u.tint, lift: u.lift, uRain: u.uRain, fade: u.fade, dmg: u.dmg });
    }
    size(w, h, dpr) { this.W = w; this.H = h; this.dpr = dpr; this.r.setPixelRatio(1); this.r.setSize(Math.round(w * dpr), Math.round(h * dpr), false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.tk !== this.kind()) this.targets(); }
    kind() { const Q = this.Q; return [this.W, this.H, this.dpr, this.scale, Q.msaa, this.split, Q.ao, Q.con, Q.vol > 1, Q.taa].join(); } // everything the targets depend on
    targets() {
      this.tk = this.kind(); const Q = this.Q, k = Math.min(this.dpr * this.scale, Math.sqrt(16.6e6 / (this.W * this.H))), w = Math.max(320, Math.round(this.W * k)), h = Math.max(180, Math.round(this.H * k)); // twice a 4K screen would not fit in the memory of most graphics cards
      if (this.rt) for (const t of [this.rt, this.t1, this.t2, this.ra, this.rb, this.rf, this.rr, this.rv, this.rw, ...this.bd, ...this.bu]) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
      const mk = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
      const dt = new THREE.DepthTexture(w, h, THREE.FloatType); dt.minFilter = dt.magFilter = THREE.NearestFilter; const ro = { depthBuffer: true, samples: Q.msaa, depthTexture: dt }; if (this.split) { this.rt = new THREE.WebGLMultipleRenderTargets(w, h, 3, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...ro }); this.rt.texture[2].type = THREE.UnsignedByteType; } else this.rt = mk(w, h, ro); this.ovk.targets(w, h, mk, Q); this.t1 = mk(w, h); this.t2 = mk(w, h); const hw = w >> 1, hh = h >> 1; this.ra = mk(hw, hh, { type: THREE.UnsignedByteType }); this.rb = mk(hw, hh, { type: THREE.UnsignedByteType }); this.rf = mk(hw, hh); this.rv = mk(hw, hh); this.rw = mk(hw, hh); if (!this.lA) { this.lA = mk(2, 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.lB = mk(2, 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); } this.rr = mk(w >> 2, h >> 2); this.bd = []; this.bu = []; for (let i = 0; i < 6; i++) { this.bd.push(mk(w >> (i + 1), h >> (i + 1))); if (i < 5) this.bu.push(mk(w >> (i + 1), h >> (i + 1))); } this.w = w; this.h = h; this.cut = true;
    }
    probe(p, hide, all) { if (!this.cube) { this.cube = new THREE.WebGLCubeRenderTarget(192, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cc = new THREE.CubeCamera(0.4, 420, this.cube); this.cc.coordinateSystem = this.r.coordinateSystem; this.cc.updateCoordinateSystem(); this.pf = 0; } const r = this.r, v = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); this.cc.position.copy(p); this.cc.updateMatrixWorld(true); for (let k = 0; k < (all ? 6 : 1); k++) { const f = this.pf++ % 6, g = this.cube.texture.generateMipmaps; r.setRenderTarget(this.cube, f); r.clear(); r.render(this.scene, this.cc.children[f]); } hide.forEach((o, i) => { o.visible = v[i]; }); r.setRenderTarget(null); }
    pass(m, rt, un) { for (const k in un) m.uniforms[k].value = un[k]; m.uniforms.tDepth.value = this.rt.depthTexture; const t = rt || { width: this.r.domElement.width, height: this.r.domElement.height }; m.uniforms.uRes.value.set(t.width, t.height); this.qs.material = m; this.r.setRenderTarget(rt); this.r.render(this.qscene, this.qcam); }
    flags({ wet, night, rain }) { const s = this.def; s(this.comp, 'WET', wet); s(this.comp, 'NIGHT', night); this.night = night; this.sunny(); s(this.fin, 'RAIN', rain); }
    // compile every shader variant against the real targets before the first frame is shown
    async warm(step) {
      const r = this.r, wait = () => new Promise(q => setTimeout(q, 0)), T = this.rt; const ready = p => { try { return !p.isReady || p.isReady(); } catch (e) { return true; } };
      const poll = async (a, b) => { const t0 = performance.now(); for (;;) { const P = r.info.programs, n = P.filter(ready).length; step(a + (b - a) * (n / Math.max(1, P.length))); if (n >= P.length || performance.now() - t0 > 60000) return; await new Promise(q => setTimeout(q, 40)); } };
      const tm = (this.tm = []), mark = n => tm.push([n, Math.round(performance.now())]); mark('start'); r.setRenderTarget(T); r.compile(this.scene, this.cam); mark('compiled'); const Q = this.Q, K = this.ovk; for (const m of [...(Q.ao > 1 ? [K.gi, K.giBlur] : [this.ao, this.aoBlur]), Q.vol > 1 ? K.vol : this.vol, this.volBlur, this.lumM, this.comp, this.over, this.mb, this.rays, this.down, this.up, ...(Q.con ? [K.con] : []), ...(Q.taa ? [K.taa] : [])]) { this.qs.material = m; r.setRenderTarget(this.t1); r.compile(this.qscene, this.qcam); } r.setRenderTarget(this.rf); r.compile(this.fx, this.cam); if (this.late.children.length) { r.setRenderTarget(this.t2); r.compile(this.late, this.cam); } this.qs.material = this.fin; r.setRenderTarget(null); r.compile(this.qscene, this.qcam); mark('post'); await poll(0, 0.55); mark('polled');
      // then draw each mesh once, so drivers that finish pipelines at first draw do it here
      const L = []; this.scene.traverse(o => { if (o.isMesh && o.visible) L.push(o); }); const seen = new Set(), pick = []; for (const o of L) { const mt = Array.isArray(o.material) ? o.material[0] : o.material, pr = r.properties.get(mt).currentProgram, k = [pr ? pr.id : mt.uuid, mt.side, mt.blending, mt.transparent, mt.depthWrite, mt.alphaToCoverage, mt.polygonOffset, !!o.isInstancedMesh, !!o.instanceColor].join(); if (!seen.has(k)) { seen.add(k); pick.push(o); } } const vis = L.map(o => o.visible), cull = pick.map(o => o.frustumCulled); for (const o of L) o.visible = false; const sm = r.shadowMap.enabled; let t = performance.now(); for (let i = 0; i < pick.length; i++) { pick[i].visible = true; pick[i].frustumCulled = false; r.setRenderTarget(T); r.render(this.scene, this.cam); pick[i].visible = false; pick[i].frustumCulled = cull[i]; if (performance.now() - t > 30) { step(0.55 + 0.4 * (i + 1) / pick.length); await wait(); t = performance.now(); } } L.forEach((o, i) => { o.visible = vis[i]; }); step(0.97); mark('drawn ' + pick.length); await wait(); this.force = true; this.cut = true; this.render(0.016); await wait(); this.force = true; this.cut = true; step(1); mark('frame');
    }
    render(dt) {
      const r = this.r, c = this.cam; r.info.reset(); c.updateMatrixWorld(); const Q = this.Q, K = this.ovk; K.begin(c, Q.taa); const VP = Q.taa ? K.cur : this.vp; this.vp.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.invVP.copy(this.vp).invert(); if (this.cut) { this.prevVP.copy(VP); this.carPrev.copy(this.carM); this.cut = false; K.cut = true; }
      r.setRenderTarget(this.rt); r.setClearColor(0x000000, 1); r.clear(); if (this.split) for (const i of [1, 2]) r.getContext().clearBufferfv(6144, i, [0, 0, 0, 0]); /* 6144: COLOR. The sky comes last and leaves nothing here */ r.render(this.scene, c); // shadows render inside
      if (this.split) K.light(Q); if (Q.ao > 1); else if (Q.ao) { this.pass(this.ao, this.ra, {}); this.pass(this.aoBlur, this.rb, { tIn: this.ra.texture }); } else { r.setRenderTarget(this.rb); r.setClearColor(0xffffff, 1); r.clear(); }
      if (Q.vol > 1 && this.volOn) { K.rays(this.volAmt || 0); this.pass(this.volBlur, this.rw, { tIn: K.rv.texture }); } else if (this.volOn) { const a = this.sun[1].shadow, b = this.sun[2].shadow; if (a.map && b.map) { this.pass(this.vol, this.rv, { tS1: a.map.texture, tS2: b.map.texture, mS1: a.matrix, mS2: b.matrix, volA: this.volAmt || 0 }); this.pass(this.volBlur, this.rw, { tIn: this.rv.texture }); } }
      const T = this.rt.texture; let lit = this.t1; const ao = (Q.ao > 1 ? K.r2 : this.rb).texture; if (this.split) this.pass(this.comp, this.t1, { tIn: T[0], tAux: T[1], tAlb: T[2], tAO: ao, tCon: K.rc && K.rc.texture, tVol: this.rw.texture, uCan: Q.can ? 1 : 0 }); else this.pass(this.comp, this.t1, { tIn: T, tAO: ao, tVol: this.rw.texture }); if (Q.taa) { K.end(c); lit = K.smooth(this.t1); } if (this.fxMat) this.fxMat.uniforms.tDepth.value = this.rt.depthTexture, this.fxMat.uniforms.uInvVP.value = this.invVP, this.fxMat.uniforms.uRes.value.set(this.rf.width, this.rf.height);
      r.setRenderTarget(this.rf); r.setClearColor(0x000000, 0); r.clear(); r.render(this.fx, c); this.pass(this.over, this.t2, { tIn: lit.texture, tFx: this.rf.texture }); if (this.wx.parent === this.late && this.wx.visible) { const u = this.wx.material.uniforms; u.tDepth.value = this.rt.depthTexture; u.uRes.value.set(this.w, this.h); r.setRenderTarget(this.t2); r.render(this.late, c); }
      const dofOn = this.dof > 0 && !!Q.dof; if (!!this.mb.defines.DOF !== dofOn) { if (dofOn) this.mb.defines.DOF = 1; else delete this.mb.defines.DOF; this.mb.needsUpdate = true; } this.mb.uniforms.uCarInv.value.copy(this.carM).invert(); this.pass(this.mb, this.t1, { tIn: this.t2.texture, uAmt: ((this.blur * Q.blur) / 100) * Math.min(1.2, 0.0044 / Math.max(dt, 0.002)), uDof: this.mb.uniforms.uDof.value.set(this.focus, this.dof) });
      const s = new V3().copy(U.uSun.value).multiplyScalar(500).add(c.position).applyMatrix4(this.vp); const sd = new V3(); c.getWorldDirection(sd); const f = sd.dot(U.uSun.value), ray = f > 0.1 ? this.rayAmt * Math.min(1, (f - 0.1) * 3) : 0; if (ray > 0) this.pass(this.rays, this.rr, { tIn: this.t1.texture, sp: this.rays.uniforms.sp.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, ray) }); else if (this.rayOn) { r.setRenderTarget(this.rr); r.clear(); } this.rayOn = ray > 0;
      for (let i = 0; i < 6; i++) this.pass(this.down, this.bd[i], { tIn: i ? this.bd[i - 1].texture : this.t1.texture, th: i ? 0 : 0.9 }); for (let i = 4; i >= 0; i--) this.pass(this.up, this.bu[i], { tIn: i === 4 ? this.bd[5].texture : this.bu[i + 1].texture, tHi: this.bd[i].texture });
      this.pass(this.lumM, this.lB, { tIn: this.t1.texture, tPrev: this.lA.texture, k: this.lumReset ? 1 : 1 - Math.exp(-dt * 1.6) }); this.lumReset = false; { const q = this.lA; this.lA = this.lB; this.lB = q; }
      this.pass(this.fin, null, { tLum: this.lA.texture, tIn: this.t1.texture, tBloom: this.bu[0].texture, tRays: this.rr.texture }); this.prevVP.copy(VP); this.carPrev.copy(this.carM);
    }
  }
  window.GFX = { Gfx, U, NOISE };
})();
