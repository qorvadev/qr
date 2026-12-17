/* WAAW illustrations: small 3D scenes in frosted resin, drawn live in the page.

   HOW IT WORKS
   Each illustration is one <canvas> and one fragment shader. Nothing is modelled or
   pre-rendered: every shape is a formula for "how far is this point from the surface"
   (a signed distance field), and the shader walks a ray from the camera through each
   pixel until it meets a shape (ray marching). That gives real 3D forms with a few lines
   per shape, no library, and motion that is just numbers changing over time.

   The material is frosted resin, not clear glass: you cannot see through it, and nothing
   is mirror-sharp. It is built in four layers, in this order:
     1. body      the ray is walked on through the shape to its far side; the distance it
                  travelled is the thickness. Thick parts are the full colour, thin parts
                  (edges, side walls) are pale and seem lit from within.
     2. soft light  the lit side is a little paler and outlines fade pale, like milk.
                  Nothing is ever darker than the shape's own colour.
     3. sheen     a wide soft glow and one slow travelling strip of light are reflected in
                  the surface. As a shape turns, they slide across it.
     4. lines     a thin line of light along every edge, and around the outline.
   Behind the shapes: a very soft tinted shadow on an unseen wall, and a halo of light.

   MOTION
     - always: each scene drifts and rocks slowly (uTime).
     - the pointer: the camera leans toward it, so the lights slide (uPtr).
     - the act: each scene has one move, 0 to 1 (uAct). The kit slides into a row, the
       posts slide into a row, the phone slides out beside the window. It plays while a mouse is on the card, and by itself
       every few seconds otherwise (so it plays on phones too).

   TO USE
     <div class="illo" data-illo="kit"></div>     kit | carousel | webrow (in use). Spare:
       mark | swatches | lockup (brand); suite | devkit | screens | code | click | layout |
       phone | layers | flow | globe | morph | build | revamp | orbit (web)
     drafts | final are the two pictures in "How we use AI" (centred, not left-aligned).
     project (a folder) | monthly (a calendar) are the two "Work with us" cards on the Approach page.
     lockups (a logo set two ways) | system (a guidelines sheet and a colour fan) | launch (a bag,
       a card and a post) are the three "What you get" cards on the Branding page (centred, large).
   Add data-illo-align="left" to sit the scene at the left of the div, --illo-pad (in px)
   in from its edge; without it the scene is centred.
   The script adds the canvas. The pointer is read from the nearest [data-illo-host] (or
   .svc-card). Colours come from CSS: --illo-deep, --illo-mid, --illo-lite (dark to light), and
   --illo-density (1 by default; higher lets less light through, for dark glass) and
   --illo-glow (1 by default; lower dims the light on the far side of a shape) and
   --illo-shadow (0.09 by default; the strength of the shadow behind the shapes).
   data-illo-dark="hover": for a card that turns dark while pointed at (the Branding page's
   "What you get" cards). The shadow and the halo fade out while the card is dark.
   data-illo-res="1.5" draws half as many pixels again each way (3 per point on a 2x screen): use
   it for a small scene with fine detail; it costs more than twice the drawing.
   Size: a scene is drawn to fit the div's height, so a shorter div gives a smaller scene;
   --illo-scale (1 by default) makes it smaller or larger within the same div.
   While it draws the div has the class is-live. With no WebGL, or if drawing fails, the
   div gets is-off instead, and the page shows whatever is inside it (a fallback icon).
   With "reduce motion" on, one still frame is drawn. Off screen, nothing is drawn.
   To try scenes at any size: _drafts/illo-lab.html (add ?s=mark for a large one).

   TO ADD A SCENE: write a new "#elif SCENE == n" block below with a scene() function that
   returns (distance, material), then add its name to SCENES. Materials: 0 full colour,
   1 pale, 2 white. Values between 0 and 1 blend the first two. Add 3 (3 to 4) for the
   same tones with no line of light on the edges: use it for small raised details, which
   would otherwise turn white. -1 is 3. */
(function () {
  "use strict";

  var hosts = [].slice.call(document.querySelectorAll("[data-illo]"));
  if (!hosts.length) return;
  if (!window.WebGLRenderingContext) { hosts.forEach(function (h) { h.classList.add("is-off"); }); return; }

  var SCENES = { mark: 1, carousel: 2, screens: 3, kit: 4, swatches: 5, lockup: 6, code: 7, click: 8, layout: 9, phone: 10, layers: 11, flow: 12, globe: 13, morph: 14, build: 15, revamp: 16, orbit: 17, suite: 18, devkit: 19, webrow: 20, pick: 21, drafts: 22, final: 23, project: 24, monthly: 25, lockups: 26, system: 27, launch: 28 };
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}";

  var FRAG = [
    "precision highp float;",
    "uniform vec2 uRes;",
    "uniform float uTime;",
    "uniform vec2 uPtr;",
    "uniform float uAct;",
    "uniform vec3 uDeep;",
    "uniform vec3 uMid;",
    "uniform vec3 uLite;",
    "uniform float uDense;",
    "uniform float uGlow;",
    "uniform float uShade;",
    "uniform float uAlign;",
    "uniform float uPad;",
    "uniform float uScale;",
    "uniform float uDark;",

    "const vec3 KEY = vec3(-0.5145, 0.6860, 0.5145);",   // the window light, up and to the left
    "const float CAM = 8.5;",                             // camera distance: far, with a long lens

    "mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}",
    "float smax(float a,float b,float k){float h=clamp(0.5-0.5*(b-a)/k,0.0,1.0);return mix(b,a,h)+k*h*(1.0-h);}",
    "float ease(float x){x=clamp(x,0.0,1.0);return x*x*(3.0-2.0*x);}",

    // a slab with rounded corners (rc) and softened edges (rb): b is its half size, h its half depth
    "float sdTile(vec3 p,vec2 b,float rc,float h,float rb){",
    "  vec2 q=abs(p.xy)-b+rc;",
    "  float d2=length(max(q,0.0))+min(max(q.x,q.y),0.0)-rc;",
    "  vec2 w=vec2(d2+rb,abs(p.z)-h+rb);",
    "  return min(max(w.x,w.y),0.0)+length(max(w,0.0))-rb;",
    "}",
    "float sdRoundBox(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.0))+min(max(q.x,max(q.y,q.z)),0.0)-r;}",
    // an equilateral triangle in 2D, pointing up; r is half its base
    "float sdTri(vec2 p,float r){",
    "  const float k=1.7320508;",
    "  p.x=abs(p.x)-r;p.y=p.y+r/k;",
    "  if(p.x+k*p.y>0.0)p=vec2(p.x-k*p.y,-k*p.x-p.y)/2.0;",
    "  p.x-=clamp(p.x,-2.0*r,0.0);",
    "  return -length(p)*sign(p.y);",
    "}",
    // that triangle given depth (h) and softened edges (rb)
    // a flat outline (d2, in 2D) given depth h around height z, with softened edges
    "float ext(float d2,float z,float h,float rb){vec2 w=vec2(d2+rb,abs(z)-h+rb);return min(max(w.x,w.y),0.0)+length(max(w,0.0))-rb;}",
    /* A mark printed on a surface: no shape of its own, only a change of tone. Given the
       surface's material m, the mark's tone (0 full colour to 1 pale) and its outline's
       distance d2 at this point, returns the material to use: the tone inside the outline,
       m outside, blended across the outline's edge so the edge is smooth. Printed marks
       are sharper and cheaper than raised ones; use them for anything small and flat. */
    "float printed(float m,float tone,float d2){",
    "  float base=m>2.5?m-3.0:clamp(m,0.0,1.0);",
    "  float c=smoothstep(0.009,-0.009,d2);",
    "  return c>0.0?3.0+mix(base,tone,c):m;",
    "}",
    // a flat six-sided outline, in 2D: flat at top and bottom, r from the centre to a flat side
    "float sdHex(vec2 p,float r){const vec3 k=vec3(-0.8660254,0.5,0.5773503);p=abs(p);p-=2.0*min(dot(k.xy,p),0.0)*k.xy;p-=vec2(clamp(p.x,-k.z*r,k.z*r),r);return length(p)*sign(p.y);}",
    // a flat rectangle with rounded corners, in 2D
    "float box2(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.0))+min(max(q.x,q.y),0.0)-r;}",
    // a flat oval's outline, in 2D (close enough to true distance for a thin line)
    "float oval(vec2 p,vec2 r){float k=length(p/r);return k*(k-1.0)/max(length(p/(r*r)),0.001);}",
    // distance to a line from a to b, in 2D
    "float seg(vec2 p,vec2 a,vec2 b){vec2 w=p-a,e=b-a;return length(w-e*clamp(dot(w,e)/dot(e,e),0.0,1.0));}",
    // one side of a many-cornered outline (from corner a to corner b): keeps the nearest
    // distance in d and flips s each time the point crosses to the other side of the outline
    "void side(vec2 p,vec2 a,vec2 b,inout float d,inout float s){",
    "  vec2 e=b-a,w=p-a;",
    "  vec2 q=w-e*clamp(dot(w,e)/dot(e,e),0.0,1.0);",
    "  d=min(d,dot(q,q));",
    "  bvec3 c=bvec3(p.y>=a.y,p.y<b.y,e.x*w.y>e.y*w.x);",
    "  if(all(c)||all(not(c)))s=-s;",
    "}",
    // a mouse pointer's outline, its tip at the origin
    "float sdArrow(vec2 p){",
    "  float d=1e9,s=1.0;",
    "  side(p,vec2(0.0,0.0),vec2(0.45,-0.48),d,s);",
    "  side(p,vec2(0.0,-0.66),vec2(0.0,0.0),d,s);",
    "  side(p,vec2(0.155,-0.52),vec2(0.0,-0.66),d,s);",
    "  side(p,vec2(0.26,-0.76),vec2(0.155,-0.52),d,s);",
    "  side(p,vec2(0.36,-0.715),vec2(0.26,-0.76),d,s);",
    "  side(p,vec2(0.255,-0.48),vec2(0.36,-0.715),d,s);",
    "  side(p,vec2(0.45,-0.48),vec2(0.255,-0.48),d,s);",
    "  return s*sqrt(d);",
    "}",
    "float sdPrism(vec3 p,float r,float h,float rb){",
    "  vec2 w=vec2(sdTri(p.xy,r-rb*1.7),abs(p.z)-h+rb);",
    "  return min(max(w.x,w.y),0.0)+length(max(w,0.0))-rb;",
    "}",

    /* A rough page layout printed on a landscape tile (half size 0.44 by 0.34): one of three
       arrangements of a picture block and a few lines, chosen by the tile's number v. */
    "float draftPrint(float m,vec2 q,float v){",
    "  float k=mod(v,3.0);",
    "  if(k<0.5){",
    "    m=printed(m,0.42,box2(q-vec2(0.0,0.07),vec2(0.33,0.15),0.05));",
    "    m=printed(m,0.20,box2(q-vec2(-0.12,-0.20),vec2(0.21,0.028),0.028));",
    "  }else if(k<1.5){",
    "    m=printed(m,0.42,box2(q-vec2(-0.19,0.0),vec2(0.15,0.22),0.05));",
    "    m=printed(m,0.20,box2(q-vec2(0.17,0.12),vec2(0.15,0.028),0.028));",
    "    m=printed(m,0.30,box2(q-vec2(0.13,0.0),vec2(0.11,0.022),0.022));",
    "    m=printed(m,0.30,box2(q-vec2(0.15,-0.10),vec2(0.13,0.022),0.022));",
    "  }else{",
    "    m=printed(m,0.20,box2(q-vec2(-0.10,0.19),vec2(0.23,0.03),0.03));",
    "    m=printed(m,0.20,box2(q-vec2(-0.17,0.09),vec2(0.16,0.03),0.03));",
    "    m=printed(m,0.42,box2(q-vec2(0.0,-0.12),vec2(0.33,0.13),0.05));",
    "  }",
    "  return m;",
    "}",

    "#if SCENE == 1",
    /* Mark: a thin round badge with the studio's mark raised on it in white, the way a
       logo sits on a seal. It rocks slowly; on the act it turns over once, like a coin.
       (The mark is the logo's own outline, as eleven corner points.) */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.85;}",
    "float dens(float m){return mix(22.0,1.3,m);}",
    "float sdMark(vec2 p){",
    "  float d=1e9,s=1.0;",
    "  side(p,vec2(0.5,-0.5),vec2(0.5,0.5),d,s);",
    "  side(p,vec2(-0.0843,-0.5),vec2(0.5,-0.5),d,s);",
    "  side(p,vec2(0.1607,-0.2620),vec2(-0.0843,-0.5),d,s);",
    "  side(p,vec2(0.3474,-0.0754),vec2(0.1607,-0.2620),d,s);",
    "  side(p,vec2(0.1157,0.2651),vec2(0.3474,-0.0754),d,s);",
    "  side(p,vec2(-0.1626,0.0613),vec2(0.1157,0.2651),d,s);",
    "  side(p,vec2(0.0674,-0.1687),vec2(-0.1626,0.0613),d,s);",
    "  side(p,vec2(-0.3384,-0.3133),vec2(0.0674,-0.1687),d,s);",
    "  side(p,vec2(-0.5,-0.1516),vec2(-0.3384,-0.3133),d,s);",
    "  side(p,vec2(-0.5,0.5),vec2(-0.5,-0.1516),d,s);",
    "  side(p,vec2(0.5,0.5),vec2(-0.5,0.5),d,s);",
    "  return s*sqrt(d);",
    "}",
    "vec2 scene(vec3 p){",
    "  p*=1.08;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.yz*=rot(0.40+0.07*sin(t*0.37+1.0));",
    "  p.xz*=rot(-0.44+0.18*sin(t*0.45)+6.2832*a);",
    // the badge
    "  vec2 w=vec2(length(p.xy)-0.98+0.03,abs(p.z)-0.065+0.03);",
    "  float d=min(max(w.x,w.y),0.0)+length(max(w,0.0))-0.03;",
    "  float m=0.0;",
    // the mark, on both faces; worked out only close to it (it is the costly part)
    "  float zf=abs(p.z)-0.065;",
    "  float dm=max(length(p.xy)-0.70,abs(zf)-0.05);",
    "  if(dm<0.06){",
    "    vec2 mp=vec2(p.z>0.0?p.x:-p.x,p.y);",
    "    vec2 k=vec2(sdMark(mp/0.96)*0.96+0.014,abs(zf-0.01)-0.03+0.014);",
    "    dm=min(max(k.x,k.y),0.0)+length(max(k,0.0))-0.014;",
    "  }",
    "  if(dm<d){d=dm;m=2.0;}",
    "  return vec2(d/1.08,m);",
    "}",

    "#elif SCENE == 2",
    /* Carousel: three posts in a stack, the front one a video (a white play mark on
       it). On the act the two behind slide out to the right, into a row: a carousel. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.55;}",
    "float dens(float m){return mix(9.0,1.3,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.22;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.48+0.16*sin(t*0.45),-0.06,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  vec3 q=p;",
    "  float d=1e9,m=0.0;",
    // the two posts behind
    "  for(int i=0;i<2;i++){",
    "    float f=i==0?1.0:2.0;",
    "    q=p-vec3(mix(0.16*f,0.74*f,a),mix(0.10*f,0.0,a),mix(-0.24*f,-0.115*f,a));",
    "    q.xy*=rot(mix(-0.045*f,0.0,a));",
    "    float di=sdTile(q,vec2(0.70,0.88),0.22,0.05,0.03);",
    "    if(di<d){d=di;m=mix(0.40*f,0.38+0.16*f,a);}",
    "  }",
    // the post in front, with the play mark
    "  q=p;",
    "  float df=sdTile(q,vec2(0.70,0.88),0.22,0.055,0.03);",
    "  if(df<d){d=df;m=0.0;}",
    "  vec3 u=q-vec3(0.05,0.0,0.07);",
    "  u.xy=vec2(-u.y,u.x);",
    "  float play=sdPrism(u,0.25,0.035,0.03);",
    "  if(play<d){d=play;m=2.0;}",
    "  return vec2(d/1.22,m);",
    "}",

    "#elif SCENE == 3",
    /* Screens: a browser window (its three dots, a picture, a line of text) with a phone
       standing in front of it (its speaker and one app). A website and an app. On the act
       the phone steps out to the side and turns to face you. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -1.41;}",
    "float dens(float m){return mix(9.0,1.3,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.75);",
    "  p.xz*=rot(0.30+0.12*sin(t*0.43)-0.14*a);",
    "  p.yz*=rot(0.08+0.05*sin(t*0.35+0.8));",
    // the window
    "  vec3 w=p-vec3(-0.26,0.06,-0.22);",
    "  float d=sdTile(w,vec2(1.30,0.86),0.17,0.05,0.03);",
    "  float m=1.0;",
    "  vec3 q=w-vec3(-1.02,0.60,0.055);",
    "  float dd=min(length(q)-0.06,min(length(q-vec3(0.19,0.0,0.0))-0.06,length(q-vec3(0.38,0.0,0.0))-0.06));",
    "  if(dd<d){d=dd;m=-1.0;}",
    "  float db=min(sdTile(w-vec3(-0.30,-0.02,0.06),vec2(0.74,0.30),0.08,0.03,0.02),sdTile(w-vec3(-0.56,-0.56,0.06),vec2(0.48,0.07),0.07,0.03,0.02));",
    "  if(db<d){d=db;m=0.52;}",
    // the phone
    "  vec3 f=p-vec3(mix(0.92,1.20,a),mix(-0.14,-0.06,a),mix(0.16,0.40,a));",
    "  f.xz*=rot(mix(-0.06,-0.36,a));",
    "  f.xy*=rot(mix(0.07,-0.02,a));",
    "  float df=sdTile(f,vec2(0.46,0.86),0.15,0.055,0.03);",
    "  if(df<d){d=df;m=0.0;}",
    "  float ds=min(sdTile(f-vec3(0.0,0.66,0.06),vec2(0.13,0.04),0.04,0.02,0.015),sdTile(f-vec3(0.0,-0.04,0.065),vec2(0.23,0.23),0.09,0.03,0.02));",
    "  if(ds<d){d=ds;m=2.0;}",
    "  return vec2(d/1.1,m);",
    "}",
    "#elif SCENE == 4",
    /* Kit: the three parts of an identity. A round badge with a symbol (the logo), a tile
       with "Aa" (the type), a swatch with three tones (the colour). They sit in a loose
       overlap; on the act they slide out to the right into an even row. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.57;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    // the logo: a badge with a four-leaf symbol
    "  vec3 q=p-vec3(0.0,mix(-0.07,0.0,a),0.22);",
    "  float d=ext(length(q.xy)-0.62,q.z,0.055,0.03);",
    "  float m=0.0;",
    "  float ds=ext(length(abs(q.xy)-0.15)-0.17,q.z-0.07,0.03,0.015);",
    "  if(ds<d){d=ds;m=2.0;}",
    // the type: a tile with Aa
    "  q=p-vec3(mix(0.80,1.36,a),mix(0.10,0.0,a),0.0);",
    "  q.xy*=rot(mix(-0.07,0.0,a));",
    "  float dt=sdTile(q,vec2(0.56,0.56),0.15,0.05,0.03);",
    "  if(dt<d){",
    "    d=dt;m=1.0;",
    "    if(q.z>0.035){",
    "      float g=min(min(seg(q.xy,vec2(-0.20,0.24),vec2(-0.40,-0.22)),seg(q.xy,vec2(-0.20,0.24),vec2(0.0,-0.22))),seg(q.xy,vec2(-0.31,-0.06),vec2(-0.09,-0.06)));",
    "      g=min(g,min(abs(length(q.xy-vec2(0.25,-0.08))-0.14),seg(q.xy,vec2(0.39,0.07),vec2(0.39,-0.22))))-0.047;",
    "      m=printed(m,0.0,g);",
    "    }",
    "  }",
    // the colour: a swatch with three tones
    "  q=p-vec3(mix(1.42,2.36,a),mix(-0.04,0.0,a),-0.22);",
    "  q.xy*=rot(mix(0.09,0.0,a));",
    "  float dc=sdTile(q,vec2(0.32,0.60),0.10,0.05,0.03);",
    "  if(dc<d){",
    "    d=dc;m=1.0;",
    "    if(q.z>0.035){",
    "      m=printed(m,0.0,box2(q.xy-vec2(0.0,0.34),vec2(0.22,0.13),0.05));",
    "      m=printed(m,0.38,box2(q.xy-vec2(0.0,0.03),vec2(0.22,0.13),0.05));",
    "      m=printed(m,0.72,box2(q.xy-vec2(0.0,-0.28),vec2(0.22,0.13),0.05));",
    "    }",
    "  }",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 5",
    /* Swatches: a fan deck of four tone chips, pinned by a rivet at the foot, dark at the
       front to pale at the back. On the act the fan opens wide to the right. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.34;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  float d=1e9,m=0.0;",
    "  for(int i=0;i<4;i++){",
    "    float f=float(i);",
    "    vec3 q=p-vec3(0.0,0.0,-0.115*f);",
    "    q.y+=0.70;q.xy*=rot(f*mix(0.14,0.40,a));q.y-=0.70;",
    "    float dc=sdTile(q,vec2(0.36,0.88),0.14,0.05,0.03);",
    "    if(dc<d){d=dc;m=f*0.30;}",
    "  }",
    "  float dr=ext(length(p.xy-vec2(0.0,-0.70))-0.075,p.z-0.06,0.02,0.01);",
    "  if(dr<d){d=dr;m=2.0;}",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 6",
    /* Lockup: a logo as it is usually set. A rounded tile with a symbol, and beside it a
       name and a line under the name. At rest the two bars are tucked behind the tile; on
       the act they slide out to the right. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.57;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  vec3 q=p-vec3(0.0,0.0,0.14);",
    "  float d=sdTile(q,vec2(0.62,0.62),0.20,0.055,0.03);",
    "  float m=0.0;",
    "  float ds=ext(length(abs(q.xy)-0.16)-0.18,q.z-0.07,0.03,0.015);",
    "  if(ds<d){d=ds;m=2.0;}",
    "  float dn=sdTile(p-vec3(mix(0.55,1.62,a),0.17,-0.08),vec2(0.82,0.17),0.17,0.05,0.03);",
    "  if(dn<d){d=dn;m=0.45;}",
    "  float dl=sdTile(p-vec3(mix(0.35,1.30,a),-0.30,-0.08),vec2(0.50,0.09),0.09,0.05,0.03);",
    "  if(dl<d){d=dl;m=1.0;}",
    "  return vec2(d/1.1,m);",
    "}",
    "#elif SCENE == 7",
    /* Code: a window with </> raised on it in white, the sign for a website being built.
       On the act the two brackets part and the slash turns right round. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.90;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  float d=sdTile(p,vec2(1.04,0.76),0.18,0.055,0.03);",
    "  float m=0.0;",
    "  vec3 q=p-vec3(-0.76,0.50,0.06);",
    "  float dd=min(length(q)-0.055,min(length(q-vec3(0.17,0.0,0.0))-0.055,length(q-vec3(0.34,0.0,0.0))-0.055));",
    "  if(dd<d){d=dd;m=2.0;}",
    "  vec2 g=p.xy-vec2(0.0,-0.10);",
    "  vec2 gl=vec2(abs(g.x)-0.10*a,g.y);",
    "  float gd=min(seg(gl,vec2(0.58,0.0),vec2(0.32,0.25)),seg(gl,vec2(0.58,0.0),vec2(0.32,-0.25)));",
    "  vec2 gs=g*rot(3.1416*a);",
    "  gd=min(gd,seg(gs,vec2(-0.09,-0.29),vec2(0.09,0.29)));",
    "  float dg=ext(gd-0.055,p.z-0.075,0.03,0.015);",
    "  if(dg<d){d=dg;m=2.0;}",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 8",
    /* Click: a button and a pointer. At rest the pointer waits off the button's corner;
       on the act it glides onto the button and presses it: the button sinks a little and
       three short ticks flick out from the pointer's tip. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.86;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  float press=smoothstep(0.72,1.0,a);",
    // the button, with its label
    "  vec3 q=p-vec3(0.0,0.10,-0.06*press);",
    "  float d=sdTile(q,vec2(0.98,0.38),0.38,0.07,0.035);",
    "  float m=1.0;",
    "  float dl=sdTile(q-vec3(-0.30,0.0,0.075),vec2(0.34,0.075),0.075,0.018,0.012);",
    "  if(dl<d){d=dl;m=3.0;}",
    // the pointer
    "  vec3 c=p-vec3(mix(1.06,0.52,a),mix(-0.40,-0.02,a),0.26-0.06*press);",
    "  float dc=ext(sdArrow(c.xy)-0.022,c.z,0.045,0.025);",
    "  if(dc<d){d=dc;m=0.0;}",
    // the click: three ticks from the tip
    "  float r1=0.13+0.15*press;",
    "  float dt=min(seg(c.xy,vec2(-0.13,0.0),vec2(-r1,0.0)),min(seg(c.xy,vec2(-0.092,0.092),vec2(-r1,r1)*0.7071),seg(c.xy,vec2(0.0,0.13),vec2(0.0,r1))));",
    "  float dk=ext(dt-0.03*press,c.z+0.10,0.02,0.01);",
    "  if(press>0.02&&dk<d){d=dk;m=3.0;}",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 9",
    /* Layout: a window holding four blocks of an interface, in four greys, with one white
       button on the main block. On the act the blocks change places and sizes: the same
       parts, laid out again. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -1.06;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  float d=sdTile(p,vec2(1.22,0.84),0.18,0.05,0.03);",
    "  float m=1.0;",
    "  vec3 q=p-vec3(-0.94,0.60,0.055);",
    "  float dd=min(length(q)-0.05,min(length(q-vec3(0.16,0.0,0.0))-0.05,length(q-vec3(0.32,0.0,0.0))-0.05));",
    "  if(dd<d){d=dd;m=3.0;}",
    "  float z=p.z-0.06;",
    // the main block, and its button
    "  vec2 ca=mix(vec2(-0.60,-0.14),vec2(-0.46,0.11),a);",
    "  float b=sdTile(vec3(p.xy-ca,z),mix(vec2(0.42,0.50),vec2(0.56,0.25),a),0.09,0.02,0.012);",
    "  if(b<d){d=b;m=3.0;}",
    "  b=sdTile(vec3(p.xy-ca-mix(vec2(-0.12,-0.32),vec2(-0.24,-0.08),a),z-0.03),vec2(0.20,0.065),0.065,0.014,0.01);",
    "  if(b<d){d=b;m=2.0;}",
    // the other three
    "  b=sdTile(vec3(p.xy-mix(vec2(0.46,0.11),vec2(0.60,-0.14),a),z),mix(vec2(0.56,0.25),vec2(0.42,0.50),a),0.09,0.02,0.012);",
    "  if(b<d){d=b;m=3.55;}",
    "  b=sdTile(vec3(p.xy-mix(vec2(0.14,-0.43),vec2(-0.74,-0.43),a),z),mix(vec2(0.24,0.21),vec2(0.28,0.21),a),0.09,0.02,0.012);",
    "  if(b<d){d=b;m=3.28;}",
    "  b=sdTile(vec3(p.xy-mix(vec2(0.74,-0.43),vec2(-0.14,-0.43),a),z),mix(vec2(0.28,0.21),vec2(0.24,0.21),a),0.09,0.02,0.012);",
    "  if(b<d){d=b;m=3.78;}",
    "  return vec2(d/1.1,m);",
    "}",
    "#elif SCENE == 10",
    /* Phone: an app on a phone. A speaker at the top, then a list: each row a picture and
       two lines of text. On the act the list scrolls up by one row. The rows repeat for
       ever and are cut off at the screen's edge. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.50;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  float d=sdTile(p,vec2(0.54,1.0),0.18,0.055,0.03);",
    "  float m=0.0;",
    "  float ds=sdTile(p-vec3(0.0,0.85,0.06),vec2(0.12,0.035),0.035,0.014,0.01);",
    "  if(ds<d){d=ds;m=2.0;}",
    "  vec2 r=vec2(p.x,mod(p.y+0.5*a+0.31,0.5)-0.25);",
    "  float clip=box2(p.xy-vec2(0.0,-0.07),vec2(0.43,0.77),0.10);",
    "  float dt=ext(max(box2(r-vec2(-0.25,0.0),vec2(0.13,0.13),0.05),clip),p.z-0.065,0.016,0.01);",
    "  if(dt<d){d=dt;m=2.0;}",
    "  float ln=min(box2(r-vec2(0.13,0.055),vec2(0.21,0.04),0.04),box2(r-vec2(0.06,-0.065),vec2(0.14,0.032),0.032));",
    "  float dl=ext(max(ln,clip),p.z-0.065,0.016,0.01);",
    "  if(dl<d){d=dl;m=2.0;}",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 11",
    /* Layers: three sheets stacked with air between them, seen from above and corner-on,
       the way design tools draw "layers". Dark on top, pale at the bottom. On the act the
       stack opens up. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.90;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.yz*=rot(-0.62+0.04*sin(t*0.37+1.0));",
    "  p.xz*=rot(0.785+0.10*sin(t*0.45));",
    "  float gap=mix(0.30,0.52,a);",
    "  float d=1e9,m=0.0;",
    "  for(int i=0;i<3;i++){",
    "    float f=float(i)-1.0;",
    "    float dl=sdTile(vec3(p.x,p.z,p.y-f*gap),vec2(0.70,0.70),0.17,0.04,0.025);",
    "    if(dl<d){d=dl;m=0.45-0.45*f;}",
    "  }",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 12",
    /* Flow: a user flow. A start, a path that splits, and two steps. On the act a next
       step slides out to the right of the upper one, and the path grows to meet it. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.38;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  float d=sdTile(p,vec2(0.40,0.24),0.24,0.05,0.03);",
    "  float m=0.0;",
    "  float dw=ext(length(p.xy-vec2(-0.14,0.0))-0.075,p.z-0.06,0.016,0.01);",
    "  if(dw<d){d=dw;m=2.0;}",
    // the path
    "  vec2 q=p.xy;",
    "  float w=min(seg(q,vec2(0.40,0.0),vec2(0.70,0.0)),min(seg(q,vec2(0.70,-0.42),vec2(0.70,0.42)),min(seg(q,vec2(0.70,0.42),vec2(1.0,0.42)),seg(q,vec2(0.70,-0.42),vec2(1.0,-0.42)))));",
    "  w=min(w,seg(q,vec2(1.34,0.42),vec2(mix(1.34,2.1,a),0.42)));",
    "  float dp=ext(w-0.03,p.z+0.02,0.02,0.012);",
    "  if(dp<d){d=dp;m=3.35;}",
    // two steps
    "  float dn=min(sdTile(p-vec3(1.34,0.42,0.0),vec2(0.40,0.24),0.10,0.05,0.03),sdTile(p-vec3(1.34,-0.42,0.0),vec2(0.40,0.24),0.10,0.05,0.03));",
    "  if(dn<d){d=dn;m=1.0;}",
    "  float db=min(sdTile(p-vec3(1.26,0.42,0.06),vec2(0.22,0.05),0.05,0.014,0.01),sdTile(p-vec3(1.22,-0.42,0.06),vec2(0.18,0.05),0.05,0.014,0.01));",
    "  if(db<d){d=db;m=3.3;}",
    // the next step
    "  vec3 e=p-vec3(mix(1.36,2.44,a),0.42,-0.115);",
    "  float de=sdTile(e,vec2(0.40,0.24),0.10,0.05,0.03);",
    "  if(de<d){d=de;m=0.0;}",
    "  float dc=sdTile(e-vec3(-0.06,0.0,0.06),vec2(0.20,0.05),0.05,0.014,0.01);",
    "  if(dc<d){d=dc;m=2.0;}",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 13",
    /* Globe: the web. A thin disc with a globe's lines raised on it in white: the rim, the
       equator, two parallels, and four meridians that sweep across as it turns. It turns
       slowly all the time; on the act it goes a half turn further. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.78;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  float d=ext(length(p.xy)-0.88,p.z,0.055,0.03);",
    "  float m=0.0;",
    "  const float R=0.72;",
    "  float spin=t*0.30+3.1416*a;",
    "  float g=min(abs(p.y),min(abs(abs(p.y)-0.40),abs(length(p.xy)-R)));",
    "  for(int i=0;i<4;i++){",
    "    float sx=sin(mod(spin+float(i)*0.7854,3.1416)-1.5708);",
    "    float gm=abs(oval(p.xy,vec2(max(R*abs(sx),0.012),R)));",
    "    g=min(g,p.x*sx>=0.0?gm:length(vec2(p.x,abs(p.y)-R)));",
    "  }",
    "  g=max(g-0.026,length(p.xy)-R-0.026);",
    "  float dg=ext(g,p.z-0.065,0.016,0.01);",
    "  if(dg<d){d=dg;m=2.0;}",
    "  return vec2(d/1.1,m);",
    "}",
    "#elif SCENE == 14",
    /* Morph: one screen for every device. At rest it is a browser window: three dots, a
       large block, a smaller one beside it and a white button. On the act it reshapes into a phone:
       it narrows and grows tall, the dots close up into a speaker, the blocks reflow into
       one column and the button stretches to the full width. Its left edge stays where it is. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -1.02;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  vec2 hs=mix(vec2(1.16,0.76),vec2(0.52,0.98),a);",
    "  vec3 q=p-vec3(hs.x-1.16,0.0,0.0);",
    "  float d=sdTile(q,hs,0.18,0.055,0.03);",
    "  float m=0.0;",
    "  vec3 o=q-vec3(mix(0.26-hs.x,-0.05,a),hs.y-0.17,0.06);",
    "  float sp=mix(0.17,0.05,a);",
    "  float dd=min(length(o)-0.05,min(length(o-vec3(sp,0.0,0.0))-0.05,length(o-vec3(2.0*sp,0.0,0.0))-0.05));",
    "  if(dd<d){d=dd;m=2.0;}",
    "  float z=q.z-0.062;",
    // a large block and a smaller one, printed on the screen: side by side when wide, stacked when tall
    "  if(q.z>0.04){",
    "    m=printed(m,0.92,box2(q.xy-mix(vec2(-0.40,-0.12),vec2(0.0,0.28),a),mix(vec2(0.58,0.44),vec2(0.36,0.30),a),0.08));",
    "    m=printed(m,0.60,box2(q.xy-mix(vec2(0.62,0.06),vec2(0.0,-0.24),a),mix(vec2(0.36,0.26),vec2(0.36,0.16),a),0.07));",
    "  }",
    "  float b;",
    // the button: a short pill on the wide screen, the full width of the tall one
    "  b=sdTile(vec3(q.xy-mix(vec2(0.52,-0.38),vec2(0.0,-0.64),a),z),mix(vec2(0.26,0.085),vec2(0.36,0.095),a),0.085,0.012,0.012);",
    "  if(b<d){d=b;m=2.0;}",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 15",
    /* Build: a page and its parts. At rest the parts (a header, a main block, a card and a
       white button) float loose in front of the page, each turned a little, at different
       depths. On the act they land in their places, one after another: a page, built. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.88;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  float d=sdTile(p-vec3(0.0,0.0,-0.10),vec2(1.0,0.74),0.17,0.05,0.03);",
    "  float m=1.0;",
    "  float a1=clamp(a*1.24,0.0,1.03),a2=clamp(a*1.24-0.08,0.0,1.03),a3=clamp(a*1.24-0.16,0.0,1.03),a4=clamp(a*1.24-0.24,0.0,1.03);",
    "  vec3 q=p-mix(vec3(0.84,0.60,0.42),vec3(0.0,0.50,-0.03),a1);",
    "  q.xy*=rot(0.12*(1.0-a1));",
    "  float b=sdTile(q,vec2(0.84,0.09),0.09,0.022,0.014);",
    "  if(b<d){d=b;m=3.45;}",
    "  q=p-mix(vec3(0.92,-0.06,0.74),vec3(-0.36,-0.03,-0.03),a2);",
    "  q.xy*=rot(-0.15*(1.0-a2));",
    "  b=sdTile(q,vec2(0.48,0.34),0.09,0.025,0.016);",
    "  if(b<d){d=b;m=0.0;}",
    "  q=p-mix(vec3(1.52,0.34,0.30),vec3(0.50,0.10,-0.03),a3);",
    "  q.xy*=rot(0.20*(1.0-a3));",
    "  b=sdTile(q,vec2(0.34,0.22),0.08,0.022,0.014);",
    "  if(b<d){d=b;m=3.6;}",
    "  q=p-mix(vec3(1.34,-0.56,0.98),vec3(0.42,-0.33,-0.03),a4);",
    "  q.xy*=rot(-0.12*(1.0-a4));",
    "  b=sdTile(q,vec2(0.24,0.085),0.085,0.022,0.014);",
    "  if(b<d){d=b;m=2.0;}",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 16",
    /* Revamp: before and after. A page with a white divider across it. Left of the divider
       the page is finished (a dark picture, clear lines, a white button); right of it the
       same page is flat and pale, as it was. On the act the divider slides to the right,
       and the finished page spreads with it. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -1.02;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  float d=sdTile(p,vec2(1.16,0.78),0.18,0.05,0.03);",
    "  float m=1.0;",
    "  float dv=mix(-0.08,0.98,a);",
    "  float done=step(p.x,dv);",
    "  vec3 q=p-vec3(-0.90,0.58,0.055);",
    "  float dd=min(length(q)-0.05,min(length(q-vec3(0.16,0.0,0.0))-0.05,length(q-vec3(0.32,0.0,0.0))-0.05));",
    "  if(dd<d){d=dd;m=3.0;}",
    "  float z=p.z-0.06;",
    "  float b=sdTile(vec3(p.xy-vec2(-0.46,-0.12),z),vec2(0.54,0.42),0.09,0.02,0.012);",
    "  if(b<d){d=b;m=mix(3.80,3.0,done);}",
    "  b=min(sdTile(vec3(p.xy-vec2(0.56,0.20),z),vec2(0.42,0.06),0.06,0.02,0.012),min(sdTile(vec3(p.xy-vec2(0.46,0.02),z),vec2(0.32,0.05),0.05,0.02,0.012),sdTile(vec3(p.xy-vec2(0.50,-0.14),z),vec2(0.36,0.05),0.05,0.02,0.012)));",
    "  if(b<d){d=b;m=mix(3.80,3.25,done);}",
    "  b=sdTile(vec3(p.xy-vec2(0.40,-0.40),z),vec2(0.26,0.085),0.085,0.02,0.012);",
    "  if(b<d){d=b;m=mix(3.80,2.0,done);}",
    // the divider and its handle
    "  b=min(ext(abs(p.x-dv)-0.016,p.z-0.075,0.03,0.012)+max(abs(p.y)-0.70,0.0),ext(length(p.xy-vec2(dv,-0.12))-0.10,p.z-0.09,0.03,0.015));",
    "  if(b<d){d=b;m=2.0;}",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 17",
    /* Orbit: a product and everything around it. An app tile with a pointer on it, and
       three small discs circling it, passing in front and behind. They never stop; on the
       act the circle widens and they run a little further round. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -1.06;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(-0.20+0.10*sin(t*0.45));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    "  float d=sdTile(p,vec2(0.52,0.52),0.18,0.055,0.03);",
    "  float m=0.0;",
    "  float dc=ext(sdArrow((p.xy-vec2(-0.19,0.33))/0.88)*0.88-0.012,p.z-0.07,0.02,0.012);",
    "  if(dc<d){d=dc;m=2.0;}",
    "  float R=mix(0.98,1.20,a);",
    "  for(int i=0;i<3;i++){",
    "    float th=t*0.55+float(i)*2.0944+1.3*a;",
    "    vec3 c=vec3(R*cos(th),0.30*R*sin(th)-0.02,0.85*R*sin(th));",
    "    float ds=ext(length(p.xy-c.xy)-0.17,p.z-c.z,0.04,0.025);",
    "    if(ds<d){d=ds;m=i==0?0.92:(i==1?0.45:0.0);}",
    "  }",
    "  return vec2(d/1.1,m);",
    "}",
    "#elif SCENE == 18",
    /* Suite: the Web & Products card's answer to the brand kit, in the same language. Three
       parts of the service: a round badge with </> (the build), a browser window (the
       website), a phone (the app). They sit in a loose overlap; on the act they slide out
       to the right into an even row. The window's and the phone's contents are printed. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.55;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    // the build: a badge with </>
    "  vec3 q=p-vec3(0.0,mix(-0.07,0.0,a),0.22);",
    "  float d=ext(length(q.xy)-0.60,q.z,0.055,0.03);",
    "  float m=0.0;",
    "  vec2 gl=vec2(abs(q.x),q.y);",
    "  float gd=min(seg(gl,vec2(0.37,0.0),vec2(0.21,0.155)),seg(gl,vec2(0.37,0.0),vec2(0.21,-0.155)));",
    "  gd=min(gd,seg(q.xy,vec2(-0.055,-0.18),vec2(0.055,0.18)));",
    "  float dg=ext(gd-0.04,q.z-0.07,0.03,0.015);",
    "  if(dg<d){d=dg;m=2.0;}",
    // the website: a browser window
    "  q=p-vec3(mix(0.92,1.50,a),mix(0.10,0.0,a),0.0);",
    "  q.xy*=rot(mix(-0.07,0.0,a));",
    "  float dw=sdTile(q,vec2(0.74,0.52),0.14,0.05,0.03);",
    "  if(dw<d){",
    "    d=dw;m=1.0;",
    "    if(q.z>0.035){",
    "      vec2 o=q.xy-vec2(-0.56,0.36);",
    "      m=printed(m,0.30,min(length(o),min(length(o-vec2(0.12,0.0)),length(o-vec2(0.24,0.0))))-0.04);",
    "      m=printed(m,0.0,box2(q.xy-vec2(-0.27,-0.09),vec2(0.34,0.27),0.06));",
    "      m=printed(m,0.50,min(box2(q.xy-vec2(0.39,0.12),vec2(0.21,0.04),0.04),box2(q.xy-vec2(0.33,-0.02),vec2(0.15,0.035),0.035)));",
    "      m=printed(m,0.0,box2(q.xy-vec2(0.35,-0.25),vec2(0.17,0.06),0.06));",
    "    }",
    "  }",
    // the app: a phone
    "  q=p-vec3(mix(1.78,2.70,a),mix(-0.04,0.0,a),-0.22);",
    "  q.xy*=rot(mix(0.09,0.0,a));",
    "  float df=sdTile(q,vec2(0.31,0.60),0.11,0.05,0.03);",
    "  if(df<d){",
    "    d=df;m=1.0;",
    "    if(q.z>0.035){",
    "      m=printed(m,0.30,box2(q.xy-vec2(0.0,0.47),vec2(0.09,0.026),0.026));",
    "      vec2 r=vec2(q.x,mod(q.y+0.15,0.27)-0.135);",
    "      float rows=step(abs(q.y+0.015),0.405);",
    "      m=printed(m,0.0,box2(r-vec2(-0.15,0.0),vec2(0.085,0.085),0.03)+(1.0-rows));",
    "      m=printed(m,0.50,min(box2(r-vec2(0.075,0.036),vec2(0.125,0.025),0.025),box2(r-vec2(0.045,-0.042),vec2(0.095,0.022),0.022))+(1.0-rows));",
    "    }",
    "  }",
    "  return vec2(d/1.1,m);",
    "}",
    "#elif SCENE == 19",
    /* Devkit: the suite again, a step away from the brand kit. The badge is six-sided, not
       round (dark, with </> raised on it in white). The window is larger and sits at the
       back in the middle, with the badge and the phone in front of it, one at each end. On
       the act the three spread out to the right into a row. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.49;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    // the build: a six-sided badge with </>
    "  vec3 q=p-vec3(0.0,mix(-0.12,0.0,a),mix(0.24,0.0,a));",
    "  q.xy*=rot(mix(0.10,0.0,a));",
    "  float d=ext(sdHex(q.yx,0.42)-0.10,q.z,0.055,0.03);",
    "  float m=0.0;",
    "  vec2 gl=vec2(abs(q.x),q.y);",
    "  float gd=min(seg(gl,vec2(0.34,0.0),vec2(0.19,0.15)),seg(gl,vec2(0.34,0.0),vec2(0.19,-0.15)));",
    "  gd=min(gd,seg(q.xy,vec2(-0.05,-0.17),vec2(0.05,0.17)));",
    "  float dg=ext(gd-0.04,q.z-0.07,0.03,0.015);",
    "  if(dg<d){d=dg;m=2.0;}",
    // the website: a browser window
    "  q=p-vec3(mix(0.92,1.52,a),mix(0.10,0.0,a),0.0);",
    "  q.xy*=rot(mix(-0.05,0.0,a));",
    "  float dw=sdTile(q,vec2(0.80,0.56),0.15,0.05,0.03);",
    "  if(dw<d){",
    "    d=dw;m=1.0;",
    "    if(q.z>0.035){",
    "      vec2 o=q.xy-vec2(-0.60,0.38);",
    "      m=printed(m,0.30,min(length(o),min(length(o-vec2(0.13,0.0)),length(o-vec2(0.26,0.0))))-0.045);",
    "      m=printed(m,0.0,box2(q.xy-vec2(-0.28,-0.10),vec2(0.38,0.30),0.07));",
    "      m=printed(m,0.50,min(box2(q.xy-vec2(0.43,0.12),vec2(0.23,0.045),0.045),box2(q.xy-vec2(0.36,-0.03),vec2(0.16,0.04),0.04)));",
    "      m=printed(m,0.0,box2(q.xy-vec2(0.38,-0.28),vec2(0.18,0.065),0.065));",
    "    }",
    "  }",
    // the app: a phone
    "  q=p-vec3(mix(1.66,2.83,a),mix(-0.08,0.0,a),mix(0.20,0.0,a));",
    "  q.xy*=rot(mix(0.08,0.0,a));",
    "  float df=sdTile(q,vec2(0.31,0.60),0.11,0.05,0.03);",
    "  if(df<d){",
    "    d=df;m=1.0;",
    "    if(q.z>0.035){",
    "      m=printed(m,0.30,box2(q.xy-vec2(0.0,0.47),vec2(0.09,0.026),0.026));",
    "      vec2 r=vec2(q.x,mod(q.y+0.15,0.27)-0.135);",
    "      float rows=step(abs(q.y+0.015),0.405);",
    "      m=printed(m,0.0,box2(r-vec2(-0.15,0.0),vec2(0.085,0.085),0.03)+(1.0-rows));",
    "      m=printed(m,0.50,min(box2(r-vec2(0.075,0.036),vec2(0.125,0.025),0.025),box2(r-vec2(0.045,-0.042),vec2(0.095,0.022),0.022))+(1.0-rows));",
    "    }",
    "  }",
    "  return vec2(d/1.1,m);",
    "}",

    "#elif SCENE == 20",
    /* Webrow: a website and an app. A dark browser window leads, with a small </> raised on
       it in white, kept quiet; a pale phone with a list is tucked behind it. On the act the
       phone slides out to the right, to stand beside the window. */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.71;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=1.1;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.34+0.14*sin(t*0.45),-0.05,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    // the website: a browser window with </>
    "  vec3 q=p-vec3(0.0,mix(-0.06,0.0,a),mix(0.22,0.0,a));",
    "  float d=sdTile(q,vec2(0.78,0.56),0.15,0.055,0.03);",
    "  float m=0.0;",
    "  if(q.z>0.035){",
    "    vec2 o=q.xy-vec2(-0.58,0.38);",
    "    m=printed(m,1.0,min(length(o),min(length(o-vec2(0.13,0.0)),length(o-vec2(0.26,0.0))))-0.045);",
    "  }",
    "  vec2 g=q.xy-vec2(0.0,-0.07);",
    "  vec2 gl=vec2(abs(g.x),g.y);",
    "  float gd=min(seg(gl,vec2(0.27,0.0),vec2(0.155,0.115)),seg(gl,vec2(0.27,0.0),vec2(0.155,-0.115)));",
    "  gd=min(gd,seg(g,vec2(-0.04,-0.135),vec2(0.04,0.135)));",
    "  float dg=ext(gd-0.028,q.z-0.068,0.02,0.012);",
    "  if(dg<d){d=dg;m=2.0;}",
    // the app: a phone
    "  q=p-vec3(mix(1.02,1.29,a),mix(0.10,0.0,a),0.0);",
    "  q.xy*=rot(mix(-0.07,0.0,a));",
    "  float df=sdTile(q,vec2(0.31,0.60),0.11,0.05,0.03);",
    "  if(df<d){",
    "    d=df;m=1.0;",
    "    if(q.z>0.035){",
    "      m=printed(m,0.30,box2(q.xy-vec2(0.0,0.47),vec2(0.09,0.026),0.026));",
    "      vec2 r=vec2(q.x,mod(q.y+0.15,0.27)-0.135);",
    "      float rows=step(abs(q.y+0.015),0.405);",
    "      m=printed(m,0.0,box2(r-vec2(-0.15,0.0),vec2(0.085,0.085),0.03)+(1.0-rows));",
    "      m=printed(m,0.50,min(box2(r-vec2(0.075,0.036),vec2(0.125,0.025),0.025),box2(r-vec2(0.045,-0.042),vec2(0.095,0.022),0.022))+(1.0-rows));",
    "    }",
    "  }",
    "  return vec2(d/1.1,m);",
    "}",
    "#elif SCENE == 21",
    /* Pick: one of many. Eight pale drafts in a grid (four across, two down), each with a
       different small layout printed on it, rising and falling a little. On the act one of
       them comes forward, grows, turns dark and gets a white tick, and the rest step back:
       AI makes the options, a person makes the choice. */
    "float camPitch(){return 0.12;}",
    "float leftEdge(){return -1.42;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=0.94;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.04*sin(t*0.8);",
    "  p.xz*=rot(-0.24+0.10*sin(t*0.45)+0.12*a);",
    "  p.yz*=rot(0.12+0.04*sin(t*0.37+1.0));",
    "  float d=1e9,m=1.0;",
    "  for(int i=0;i<8;i++){",
    "    float v=float(i),cx=mod(v,4.0),cy=floor(v/4.0);",
    "    float pick=i==5?1.0:0.0;",
    "    vec3 q=p-vec3((cx-1.5)*0.86,(0.5-cy)*1.06,0.0);",
    "    q.z-=0.05*sin(t*0.9+cx*0.9+cy*1.7)*(1.0-a)+pick*0.60*a-(1.0-pick)*0.10*a;",
    "    float sc=1.0+pick*0.16*a-(1.0-pick)*0.04*a;",
    "    q/=sc;",
    "    float dt=sdTile(q,vec2(0.34,0.44),0.10,0.045,0.028)*sc;",
    "    if(dt<d){",
    "      d=dt;m=mix(1.0,0.0,pick*a);",
    "      if(q.z>0.03&&pick*a<0.5){",
    "        float by=mix(0.14,-0.12,fract(v*0.37)),bh=0.11+0.07*fract(v*0.61);",
    "        m=printed(m,0.42,box2(q.xy-vec2(0.0,by),vec2(0.24,bh),0.05));",
    "        m=printed(m,0.20,box2(q.xy-vec2(-0.07,by>0.0?-0.27:0.30),vec2(0.17,0.03),0.03));",
    "      }",
    "    }",
    "    if(pick>0.5&&a>0.03){",
    "      float gd=min(seg(q.xy,vec2(-0.13,-0.01),vec2(-0.04,-0.10)),seg(q.xy,vec2(-0.04,-0.10),vec2(0.14,0.11)));",
    "      float dk=ext(gd-0.036*min(a*1.6,1.0),q.z-0.06,0.02,0.012)*sc;",
    "      if(dk<d){d=dk;m=2.0;}",
    "    }",
    "  }",
    "  return vec2(d/0.94,m);",
    "}",
    "#elif SCENE == 22",
    /* Drafts: what AI does. Eight pale rough layouts in a grid (four across, two down), all
       equal, bobbing a little. On the act a wave runs through them. No one is chosen here. */
    "float camPitch(){return 0.12;}",
    "float leftEdge(){return -2.48;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=0.82;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.03*sin(t*0.8);p.x+=0.08;",
    "  p.xz*=rot(-0.10+0.07*sin(t*0.45)+0.06*a);",
    "  p.yz*=rot(0.10+0.04*sin(t*0.37+1.0));",
    "  float d=1e9,m=1.0;",
    "  for(int i=0;i<8;i++){",
    "    float v=float(i),cx=mod(v,4.0),cy=floor(v/4.0);",
    "    vec3 q=p-vec3((cx-1.5)*1.06,(0.5-cy)*0.86,0.0);",
    "    q.z-=(0.05+0.15*a)*sin(t*0.9+cx*0.9+cy*1.7);",
    "    float dt=sdTile(q,vec2(0.44,0.34),0.10,0.045,0.028);",
    "    if(dt<d){d=dt;m=1.0;if(q.z>0.03)m=draftPrint(m,q.xy,v);}",
    "  }",
    "  return vec2(d/0.82,m);",
    "}",
    "#elif SCENE == 23",
    /* Final: what the team does. The same eight drafts, but one has been chosen: it stands
       forward, larger, in full colour, with a white tick, and the rest step back. On the
       act it comes forward a little more. */
    "float camPitch(){return 0.12;}",
    "float leftEdge(){return -2.48;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=0.82;",
    "  float t=uTime,a=uAct,e=0.78+0.22*a;",
    "  p.y-=0.03*sin(t*0.8);p.x+=0.08;",
    "  p.xz*=rot(-0.10+0.07*sin(t*0.45)+0.06*a);",
    "  p.yz*=rot(0.10+0.04*sin(t*0.37+1.0));",
    "  float d=1e9,m=1.0;",
    "  for(int i=0;i<8;i++){",
    "    float v=float(i),cx=mod(v,4.0),cy=floor(v/4.0);",
    "    float pick=i==5?1.0:0.0;",
    "    vec3 q=p-vec3((cx-1.5)*1.06,(0.5-cy)*0.86,0.0);",
    "    q.z-=0.04*sin(t*0.9+cx*0.9+cy*1.7)*(1.0-pick)+pick*0.36*e-(1.0-pick)*0.08*e;",
    "    float sc=1.0+pick*0.13*e-(1.0-pick)*0.04*e;",
    "    q/=sc;",
    "    float dt=sdTile(q,vec2(0.44,0.34),0.10,0.045,0.028)*sc;",
    "    if(dt<d){d=dt;m=1.0-pick;if(q.z>0.03&&pick<0.5)m=draftPrint(m,q.xy,v);}",
    "    if(pick>0.5){",
    "      float gd=min(seg(q.xy,vec2(-0.13,-0.01),vec2(-0.04,-0.10)),seg(q.xy,vec2(-0.04,-0.10),vec2(0.14,0.11)));",
    "      float dk=ext(gd-0.036,q.z-0.06,0.02,0.012)*sc;",
    "      if(dk<d){d=dk;m=2.0;}",
    "    }",
    "  }",
    "  return vec2(d/0.82,m);",
    "}",
    "#elif SCENE == 24",
    /* Project: a project folder. A pale back with a tab, two sheets standing in it (one with
       a picture, one with lines) and a dark front, a little lower than the back, with a
       small white label. On the act the front tips open and the sheets rise, the front one
       further. (Approach page, "Work with us": A full project.) */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.89;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=0.92;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(-0.30+0.12*sin(t*0.45));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    // the back, its tab flowing out of the top edge
    "  vec3 q=p-vec3(0.0,0.0,-0.13);",
    "  float d=-smax(-sdTile(q,vec2(0.80,0.54),0.12,0.04,0.025),-sdTile(q-vec3(-0.50,0.56,0.0),vec2(0.25,0.12),0.08,0.04,0.025),0.05);",
    "  float m=0.60;",
    // the sheet behind: lines of text
    "  q=p-vec3(0.07,mix(0.10,0.24,a),-0.07);",
    "  q.xy*=rot(-0.05);",
    "  float ds=sdTile(q,vec2(0.62,0.50),0.07,0.016,0.012);",
    "  if(ds<d){",
    "    d=ds;m=3.90;",
    "    if(q.z>0.008){",
    "      m=printed(m,0.40,box2(q.xy-vec2(0.20,0.36),vec2(0.30,0.03),0.03));",
    "      m=printed(m,0.60,box2(q.xy-vec2(0.26,0.26),vec2(0.24,0.026),0.026));",
    "    }",
    "  }",
    // the sheet in front: a picture and a title
    "  q=p-vec3(-0.05,mix(0.0,0.34,a),-0.025);",
    "  q.xy*=rot(0.035);",
    "  ds=sdTile(q,vec2(0.62,0.50),0.07,0.016,0.012);",
    "  if(ds<d){",
    "    d=ds;m=4.0;",
    "    if(q.z>0.008){",
    "      m=printed(m,0.30,box2(q.xy-vec2(-0.30,0.30),vec2(0.20,0.12),0.04));",
    "      m=printed(m,0.42,box2(q.xy-vec2(0.16,0.37),vec2(0.20,0.03),0.03));",
    "      m=printed(m,0.62,box2(q.xy-vec2(0.11,0.27),vec2(0.15,0.026),0.026));",
    "    }",
    "  }",
    // the front, hinged at its foot, and its label
    "  q=p-vec3(0.0,-0.56,0.07);",
    "  q.yz*=rot(-(0.10+0.30*a));",
    "  q-=vec3(0.0,0.40,0.0);",
    "  float df=sdTile(q,vec2(0.82,0.40),0.12,0.045,0.028);",
    "  if(df<d){d=df;m=0.0;}",
    "  float dl=sdTile(q-vec3(-0.47,-0.17,0.05),vec2(0.19,0.06),0.06,0.022,0.014);",
    "  if(dl<d){d=dl;m=2.0;}",
    "  return vec2(d/0.92,m);",
    "}",
    "#elif SCENE == 25",
    /* Monthly: a calendar. A pad of pages (one more shows behind), a dark band across the
       top, two white rings, and a grid of days: the days gone by a mid grey, the days to
       come pale, and today a small raised white tile. On the act today moves on one day.
       (Approach page, "Work with us": Monthly content.) */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -0.80;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=0.92;",
    "  float t=uTime,a=uAct;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(-0.30+0.12*sin(t*0.45));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    // the page behind
    "  float d=sdTile(p-vec3(0.055,-0.065,-0.11),vec2(0.74,0.70),0.13,0.04,0.025);",
    "  float m=0.72;",
    // the page in front, with its grid of days
    "  vec3 q=p;",
    "  float dp=sdTile(q,vec2(0.74,0.70),0.13,0.05,0.03);",
    "  if(dp<d){",
    "    d=dp;m=1.0;",
    "    if(q.z>0.035){",
    "      vec2 g=q.xy-vec2(-0.48,0.06);",
    "      vec2 c=floor((g+0.12)/0.24);",
    "      vec2 r=g-c*0.24;",
    "      float inG=step(-0.5,c.x)*step(c.x,4.5)*step(-2.5,c.y)*step(c.y,0.5);",
    "      float n=c.x-c.y*5.0;",
    "      m=printed(m,n<6.5?0.34:0.80,box2(r,vec2(0.078),0.032)+(1.0-inG));",
    "    }",
    "  }",
    // the band across the top: the page's own outline, a little proud of it
    "  float dh=smax(sdTile(q,vec2(0.74,0.70),0.13,0.064,0.03),0.36-q.y,0.022);",
    "  if(dh<d){d=dh;m=0.0;}",
    // the two rings
    "  vec3 k=vec3(abs(q.x)-0.36,q.y-0.72,q.z-0.07);",
    "  float dr=sdRoundBox(k,vec3(0.052,0.13,0.045),0.045);",
    "  if(dr<d){d=dr;m=2.0;}",
    // today: a white tile, one day on by the end of the act
    "  float e=ease(a);",
    "  vec3 w=q-vec3(-0.24+0.24*e,-0.18,0.062+0.05*sin(3.14159*clamp(a,0.0,1.0)));",
    "  float dt=sdTile(w,vec2(0.088,0.088),0.036,0.022,0.014);",
    "  if(dt<d){d=dt;m=2.0;}",
    "  return vec2(d/0.92,m);",
    "}",
    "#elif SCENE == 26",
    /* Lockups: one logo, set two ways. A round badge with a symbol, a name, and a line under
       the name. At rest they sit side by side, the bars tucked just behind the badge (the
       wide lockup); on the act the badge rises and the two bars centre under it (the stacked
       lockup). (Branding page, "What you get": The mark.) */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -1.70;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=0.90;",
    "  float t=uTime,a=uAct;",
    "  p.x-=0.11*(1.0-a);",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.30+0.12*sin(t*0.45),-0.06,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    // the symbol: a round badge with a four-leaf mark
    "  vec3 q=p-vec3(mix(-0.84,0.0,a),mix(0.0,0.46,a),0.12);",
    "  float d=ext(length(q.xy)-0.70,q.z,0.06,0.03);",
    "  float m=0.0;",
    "  float ds=ext(length(abs(q.xy)-0.17)-0.19,q.z-0.075,0.03,0.015);",
    "  if(ds<d){d=ds;m=2.0;}",
    // the name
    "  float dn=sdTile(p-vec3(mix(0.62,0.0,a),mix(0.18,-0.64,a),-0.06),vec2(0.80,0.18),0.18,0.05,0.03);",
    "  if(dn<d){d=dn;m=0.45;}",
    // the line under the name
    "  float dl=sdTile(p-vec3(mix(0.34,0.0,a),mix(-0.27,-1.06,a),-0.06),vec2(0.52,0.10),0.10,0.05,0.03);",
    "  if(dl<d){d=dl;m=1.0;}",
    "  return vec2(d/0.90,m);",
    "}",
    "#elif SCENE == 27",
    /* System: the brand's rules and its palette. A guidelines sheet (one more shows behind)
       printed with "Aa", three tone dots and a patch of pattern; in front of its corner, a
       fan deck of three colour chips (a block of tone over a blank foot with two lines).
       On the act the fan opens to the right.
       (Branding page, "What you get": The system.) */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -1.44;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  p*=0.85;",
    "  float t=uTime,a=uAct;",
    "  p.x+=0.24*a;",
    "  p.y-=0.05*sin(t*0.8)-0.04;",
    "  p.xz*=rot(-0.30+0.12*sin(t*0.45));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    // the sheet behind
    "  vec3 q=p-vec3(-0.30,-0.02,-0.27);",
    "  q.xy*=rot(0.06);",
    "  float d=sdTile(q,vec2(0.80,1.00),0.13,0.04,0.025);",
    "  float m=0.72;",
    // the guidelines sheet
    "  q=p-vec3(-0.38,0.06,-0.14);",
    "  q.xy*=rot(-0.03);",
    "  float dp=sdTile(q,vec2(0.80,1.00),0.13,0.05,0.03);",
    "  if(dp<d){",
    "    d=dp;m=1.0;",
    "    if(q.z>0.035){",
    // the type: Aa
    "      vec2 g=q.xy-vec2(-0.14,0.46);",
    "      float k=min(min(seg(g,vec2(-0.20,0.24),vec2(-0.40,-0.22)),seg(g,vec2(-0.20,0.24),vec2(0.0,-0.22))),seg(g,vec2(-0.31,-0.06),vec2(-0.09,-0.06)));",
    "      k=min(k,min(abs(length(g-vec2(0.25,-0.08))-0.14),seg(g,vec2(0.39,0.07),vec2(0.39,-0.22))))-0.047;",
    "      m=printed(m,0.0,k);",
    // the colours: three tone dots
    "      m=printed(m,0.0,length(q.xy-vec2(-0.49,-0.10))-0.10);",
    "      m=printed(m,0.38,length(q.xy-vec2(-0.23,-0.10))-0.10);",
    "      m=printed(m,0.70,length(q.xy-vec2(0.03,-0.10))-0.10);",
    // the pattern: a patch of dots
    "      g=q.xy-vec2(-0.28,-0.58);",
    "      vec2 r=mod(g+0.07,0.14)-0.07;",
    "      float inB=step(abs(g.x),0.34)*step(abs(g.y),0.20);",
    "      m=printed(m,0.50,length(r)-0.038+(1.0-inB));",
    "    }",
    "  }",
    // the palette: a fan deck of three pale chips. Each is a colour chip as printers make
    // them: a block of its tone filling the top, and a blank foot with two lines of name.
    "  for(int i=0;i<3;i++){",
    "    float f=float(i);",
    "    q=p-vec3(0.50,-0.24,0.24-0.115*f);",
    "    q.y+=0.56;q.xy*=rot(f*mix(0.24,0.44,a));q.y-=0.56;",
    "    float dc=sdTile(q,vec2(0.30,0.72),0.10,0.05,0.03);",
    "    if(dc<d){",
    "      d=dc;m=1.0;",
    "      if(q.z>0.035){",
    "        m=printed(m,f*0.36,box2(q.xy-vec2(0.0,0.27),vec2(0.262,0.412),0.065));",
    "        m=printed(m,0.30,box2(q.xy-vec2(-0.08,-0.30),vec2(0.14,0.026),0.026));",
    "        m=printed(m,0.60,box2(q.xy-vec2(-0.12,-0.40),vec2(0.10,0.022),0.022));",
    "      }",
    "    }",
    "  }",
    "  return vec2(d/0.85,m);",
    "}",
    "#elif SCENE == 28",
    /* Launch: the brand out in the world. A carrier bag with the symbol on it (packaging), a
       business card leaning on its left (stationery) and a square post on its right (social).
       On the act the three step apart into a row and straighten; the view draws back a
       little to keep them in. (Branding page, "What you get": The launch.) */
    "float camPitch(){return 0.10;}",
    "float leftEdge(){return -1.56;}",
    "float dens(float m){return mix(22.0,2.0,m);}",
    "vec2 scene(vec3 p){",
    "  float t=uTime,a=uAct,z=mix(0.90,1.10,clamp(a,0.0,1.0));",
    "  p*=z;",
    "  p.x-=0.10*a;",
    "  p.y-=0.05*sin(t*0.8);",
    "  p.xz*=rot(mix(-0.30+0.12*sin(t*0.45),-0.06,a));",
    "  p.yz*=rot(0.10+0.05*sin(t*0.37+1.0));",
    // the bag, and its handle
    "  vec3 q=p-vec3(0.0,mix(0.02,-0.10,a),-0.10);",
    "  float d=sdTile(q,vec2(0.56,0.70),0.09,0.085,0.035);",
    "  float m=0.0;",
    "  float dh=ext(max(abs(length(q.xy-vec2(0.0,0.70))-0.25)-0.035,0.66-q.y),q.z,0.03,0.018);",
    "  if(dh<d){d=dh;m=0.30;}",
    // the symbol on the bag
    "  float ds=ext(length(abs(q.xy-vec2(0.0,-0.04))-0.125)-0.14,q.z-0.105,0.03,0.015);",
    "  if(ds<d){d=ds;m=2.0;}",
    // the business card: a small symbol, a name and a line
    "  q=p-vec3(mix(-0.84,-1.28,a),mix(-0.52,-0.10,a),mix(0.16,-0.10,a));",
    "  q.xy*=rot(mix(-0.20,0.0,a));",
    "  float dc=sdTile(q,vec2(0.56,0.35),0.08,0.035,0.022);",
    "  if(dc<d){",
    "    d=dc;m=1.0;",
    "    if(q.z>0.022){",
    "      m=printed(m,0.0,length(abs(q.xy-vec2(-0.33,0.11))-0.045)-0.05);",
    "      m=printed(m,0.25,box2(q.xy-vec2(-0.16,-0.09),vec2(0.26,0.03),0.03));",
    "      m=printed(m,0.55,box2(q.xy-vec2(-0.22,-0.19),vec2(0.20,0.025),0.025));",
    "    }",
    "  }",
    // the post: a name row, and a picture of a hill and a sun
    "  q=p-vec3(mix(0.80,1.18,a),mix(-0.44,-0.10,a),mix(0.20,-0.10,a));",
    "  q.xy*=rot(mix(0.12,0.0,a));",
    "  float dq=sdTile(q,vec2(0.46,0.46),0.13,0.05,0.03);",
    "  if(dq<d){",
    "    d=dq;m=0.45;",
    "    if(q.z>0.035){",
    "      m=printed(m,0.92,length(q.xy-vec2(-0.29,0.31))-0.055);",
    "      m=printed(m,0.92,box2(q.xy-vec2(-0.04,0.31),vec2(0.15,0.028),0.028));",
    "      float pic=box2(q.xy-vec2(0.0,-0.08),vec2(0.34,0.26),0.07);",
    "      m=printed(m,0.92,pic);",
    "      m=printed(m,0.45,max(sdTri(q.xy-vec2(-0.08,-0.213),0.22),pic+0.012));",
    "      m=printed(m,0.45,length(q.xy-vec2(0.18,0.03))-0.065);",
    "    }",
    "  }",
    "  return vec2(d/z,m);",
    "}",
    "#endif",

    "float map(vec3 p){return scene(p).x;}",
    "vec3 normalAt(vec3 p){",
    "  const vec2 e=vec2(0.0022,-0.0022);",
    "  return normalize(e.xyy*map(p+e.xyy)+e.yyx*map(p+e.yyx)+e.yxy*map(p+e.yxy)+e.xxx*map(p+e.xxx));",
    "}",

    /* The light. Everything here is soft, because the surface is satin, not a mirror.
       Flat faces reflect a light panel that sits just in front of the scene: two soft
       diagonal bands that stay put and a third that travels across every seven seconds.
       The panel is near, so its reflection differs from point to point on a face: a band
       lies across the face, and slides over it as the shape turns or the camera leans.
       Curved surfaces get one soft spot instead (the bands would shrink to scratches). */
    "float sheenAt(vec3 p,vec3 r,float fr,float level){",
    "  float sky=0.14*smoothstep(-0.3,0.9,r.y)*(0.2+0.8*fr);",
    "  float spot=pow(max(dot(r,KEY),0.0),7.0)*0.62;",
    "  if(r.z<0.08)return sky+spot*(1.0-level);",
    "  vec2 h=(p+r*((3.0-p.z)/r.z)).xy;",
    "  float u=dot(h,vec2(0.8944,-0.4472));",
    "  float at=-6.5+13.0*fract(uTime/7.0);",
    "  float a1=(u+1.5)/0.95,a2=(u-1.3)/0.34;",
    "  float bands=0.56*exp(-a1*a1)+0.32*exp(-a2*a2)+0.46*smoothstep(0.62,0.0,abs(u-at));",
    "  return sky+mix(spot,bands*smoothstep(7.0,3.0,length(h)),level);",
    "}",

    // how sharply the surface bends at p: high along a shape's edges, zero on its faces
    "float bendAt(vec3 p){",
    "  const vec2 c=vec2(0.028,0.0);",
    "  return (map(p+c.xyy)+map(p-c.xyy)+map(p+c.yxy)+map(p-c.yxy)+map(p+c.yyx)+map(p-c.yyx)-6.0*map(p))/(c.x*c.x);",
    "}",

    /* The material: frosted resin. Solid colour where it is thick, pale and glowing where
       it is thin, and it never goes darker than its own colour: light only ever lifts it. */
    "vec3 shade(vec3 ro,vec3 rd,float t){",
    "  vec3 p=ro+rd*t;",
    "  float m=scene(p).y;",
    "  float plain=step(2.5,m);",
    "  m-=3.0*plain;",
    "  vec3 n=normalAt(p);",
    "  float ndv=clamp(dot(n,-rd),0.0,1.0);",
    "  float fr=pow(1.0-ndv,3.0);",
    "  float wrap=0.5+0.5*dot(n,KEY);",
    "  vec3 pale=mix(uLite,vec3(1.0),0.5);",
    "  float bend=bendAt(p);",
    "  float edge=smoothstep(8.0,16.0,bend)*step(-0.5,m)*(1.0-plain);",
    "  float sheen=sheenAt(p,reflect(rd,n),fr,max(plain,1.0-smoothstep(1.0,3.0,bend)));",
    "  vec3 col;",
    "  if(m>1.5){",
    // white: the play mark and the switch's knob
    "    col=mix(mix(uLite,vec3(1.0),0.84),vec3(1.0),smoothstep(0.1,0.85,wrap));",
    "    col=mix(col,vec3(1.0),clamp(sheen,0.0,1.0)*0.6);",
    "    return col;",
    "  }",
    "  m=clamp(m,0.0,1.0);",
    // 1. thickness: straight on through the shape to its far side
    "  vec3 pin=p-n*0.014;",
    "  float ti=0.0;",
    "  for(int i=0;i<26;i++){float d=-map(pin+rd*ti);if(d<0.003)break;ti+=max(d,0.014);if(ti>5.0)break;}",
    "  ti=2.4*(1.0-exp(-ti/2.4));",
    "  float thin=exp(-ti*dens(m)*uDense);",
    "  vec3 body=mix(uMid,uDeep,max(smoothstep(0.6,2.2,ti),smoothstep(0.62,0.22,wrap)*(1.0-plain)));",
    "  body=mix(body,mix(uLite,uMid,0.14),m);",
    "  col=mix(body,pale,thin*0.8);",
    // 2. soft light: the lit side a little paler, and silhouettes fading pale, like milk
    "  col=mix(col,pale,0.14*smoothstep(0.55,1.0,wrap));",
    "  col=mix(col,pale,0.30*pow(1.0-ndv,2.6));",
    "  col=mix(col,vec3(1.0),0.26*uGlow*pow(1.0-ndv,1.4)*smoothstep(0.35,1.0,0.5-0.5*dot(n,KEY)));",
    // 3. the satin sheen
    "  col=mix(col,vec3(1.0),clamp(sheen,0.0,1.0)*mix(0.9,0.6,m));",
    // 4. a thin line of light along every edge, and around the outline
    "  col=mix(col,vec3(1.0),edge*(0.16+0.80*smoothstep(0.30,0.92,wrap)));",
    "  col=mix(col,vec3(1.0),pow(1.0-ndv,5.0)*0.55);",
    "  return col;",
    "}",

    "void main(){",
    "  vec2 uv=(gl_FragCoord.xy*2.0-uRes)/uRes.y;",
    "  float fit=min(1.0,(uRes.x/uRes.y)/1.9)*uScale;",
    "  uv/=fit;",
    // aligned left: slide the view so the scene's left side sits uPad in from the canvas edge
    "  uv.x-=uAlign*((uPad-uRes.x/uRes.y)/fit-leftEdge()/1.28);",
    "  float yaw=uPtr.x*0.30+0.05*sin(uTime*0.31);",
    "  float pit=camPitch()-uPtr.y*0.20+0.03*sin(uTime*0.23+1.0);",
    "  vec3 ro=vec3(0.0,0.0,CAM);",
    "  vec3 rd=normalize(vec3(uv*(1.28/CAM),-1.0));",
    "  ro.yz*=rot(-pit);rd.yz*=rot(-pit);",
    "  ro.xz*=rot(yaw);rd.xz*=rot(yaw);",
    "  float px=(2.0/uRes.y)*(1.28/CAM)/fit;",

    "  float t=CAM-3.0,near=1e9,tn=t;",
    "  bool hit=false;",
    "  for(int i=0;i<72;i++){",
    "    float d=map(ro+rd*t);",
    "    float w=d/t;",
    "    if(w<near){near=w;tn=t;}",
    "    if(d<0.0012){hit=true;break;}",
    "    t+=d*0.92;",
    "    if(t>CAM+3.2)break;",
    "  }",

    // behind the shapes: a soft tinted shadow on an unseen wall, and a faint halo
    "  float tw=(-1.0-ro.z)/rd.z;",
    "  vec3 wq=ro+rd*tw;",
    "  vec3 L=normalize(vec3(-0.22,0.42,0.88));",
    "  float sh=1.0,ts=0.2;",
    "  for(int i=0;i<16;i++){",
    "    float d=map(wq+L*ts);",
    "    sh=min(sh,2.2*d/ts);",
    "    ts+=clamp(d,0.10,0.45);",
    "    if(sh<0.002||ts>5.0)break;",
    "  }",
    "  sh=clamp(sh,0.0,1.0);sh=sh*sh*(3.0-2.0*sh);",
    "  vec2 eg=min(gl_FragCoord.xy,uRes-gl_FragCoord.xy)/uRes.y;",
    "  float edge=smoothstep(0.0,0.16,min(eg.x,eg.y));",
    "  float lit=1.0-uDark;",                               // on a dark ground: no shadow, no halo
    "  float sa=(1.0-sh)*uShade*edge*lit;",
    "  vec3 rgb=mix(uDeep,uMid,0.45)*sa;",
    "  float al=sa;",
    "  float halo=exp(-max(near*tn,0.0)*3.4)*0.34*edge*lit;",
    "  rgb=rgb*(1.0-halo)+mix(vec3(1.0),uLite,0.3)*halo;",
    "  al=al*(1.0-halo)+halo;",

    "  float cov=hit?1.0:clamp(1.0-near/px,0.0,1.0);",
    "  if(cov>0.0){",
    "    vec3 col=shade(ro,rd,hit?t:tn);",
    "    rgb=mix(rgb,col,cov);",
    "    al=mix(al,1.0,cov);",
    "  }",
    "  float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);",
    "  rgb+=(n-0.5)/255.0*al;",
    "  gl_FragColor=vec4(clamp(rgb,0.0,1.0),clamp(al,0.0,1.0));",
    "}"
  ].join("\n");

  function hexToRgb(v, fallback) {
    var m = /^#?([0-9a-f]{6})$/i.exec((v || "").trim());
    var n = parseInt(m ? m[1] : fallback, 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }

  var live = [];        // the illustrations that are drawing
  var quality = 1;      // drops if frames are slow
  var slow = 0;
  var last = 0;
  var running = false;

  function Illo(host, index) {
    this.host = host;
    this.scene = SCENES[host.getAttribute("data-illo")] || 1;
    this.index = index;
    this.visible = false;
    this.ready = false;
    this.dead = false;
    this.time = 2 + index * 1.7;
    this.clock = 1 + index * 1.6;             // staggers the acts so the cards never move together
    this.act = 0; this.actV = 0;
    this.px = 0; this.py = 0; this.tx = 0; this.ty = 0;
    this.hover = false;
    this.w = 0; this.h = 0;
    this.dirty = true;
    this.dark = 0;
    this.odd = index % 2 === 1;   // at rest a scene draws every other frame: neighbours take turns
    var self = this;

    var area = host.closest("[data-illo-host]") || host.closest(".svc-card") || host;
    // data-illo-dark="hover": the card behind turns dark while it is pointed at (or tapped),
    // so the shadow and the halo, which only work on a light ground, fade out with it
    this.darkArea = host.getAttribute("data-illo-dark") === "hover" ? area : null;
    if (this.darkArea) ["pointerenter", "pointerleave", "pointerdown", "pointercancel"].forEach(function (type) {
      area.addEventListener(type, function () { self.fresh = true; start(); });
    });
    area.addEventListener("pointermove", function (e) {
      if (e.pointerType === "touch") return;
      var r = host.getBoundingClientRect();
      self.tx = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (r.width / 2)));
      self.ty = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (r.height / 2)));
      self.hover = true;
    });
    area.addEventListener("pointerleave", function () { self.hover = false; self.tx = 0; self.ty = 0; });
    area.addEventListener("focusin", function () { self.hover = true; });
    area.addEventListener("focusout", function () { self.hover = false; });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        self.visible = entries[0].isIntersecting;
        if (self.visible) { if (!self.ready && !self.dead) self.build(); start(); }
      }, { rootMargin: "120px 0px" }).observe(host);
    } else {
      this.visible = true; this.build(); start();
    }
    if ("ResizeObserver" in window) new ResizeObserver(function () { self.dirty = true; start(); }).observe(host);
    else window.addEventListener("resize", function () { self.dirty = true; start(); });
  }

  // Builds the canvas and compiles the scene, the first time it nears the screen.
  Illo.prototype.build = function () {
    var host = this.host, self = this;
    var canvas = document.createElement("canvas");
    canvas.setAttribute("aria-hidden", "true");
    var gl = null;
    try { gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false }); } catch (e) {}
    if (!gl) { this.fail(); return; }
    var compile = function (type, src) {
      var s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { if (window.console) console.warn("illo:", gl.getShaderInfoLog(s)); return null; }
      return s;
    };
    var vs = compile(gl.VERTEX_SHADER, VERT);
    var fs = compile(gl.FRAGMENT_SHADER, "#define SCENE " + this.scene + "\n" + FRAG);
    if (!vs || !fs) { this.fail(); return; }
    var prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { this.fail(); return; }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    ["uRes", "uTime", "uPtr", "uAct", "uDeep", "uMid", "uLite", "uDense", "uGlow", "uShade", "uAlign", "uPad", "uScale", "uDark"].forEach(function (name) {
      self.u[name] = gl.getUniformLocation(prog, name);
    });
    var cs = window.getComputedStyle(host);
    gl.uniform3fv(this.u.uDeep, hexToRgb(cs.getPropertyValue("--illo-deep"), "f98c47"));
    gl.uniform3fv(this.u.uMid, hexToRgb(cs.getPropertyValue("--illo-mid"), "fd994e"));
    gl.uniform3fv(this.u.uLite, hexToRgb(cs.getPropertyValue("--illo-lite"), "f9c7a4"));
    gl.uniform1f(this.u.uDense, parseFloat(cs.getPropertyValue("--illo-density")) || 1);
    var glow = parseFloat(cs.getPropertyValue("--illo-glow"));
    gl.uniform1f(this.u.uGlow, isNaN(glow) ? 1 : glow);
    var shade = parseFloat(cs.getPropertyValue("--illo-shadow"));
    gl.uniform1f(this.u.uShade, isNaN(shade) ? 0.09 : shade);
    gl.uniform1f(this.u.uAlign, host.getAttribute("data-illo-align") === "left" ? 1 : 0);
    this.pad = parseFloat(cs.getPropertyValue("--illo-pad")) || 0;
    var scale = parseFloat(cs.getPropertyValue("--illo-scale"));
    gl.uniform1f(this.u.uScale, scale > 0 ? scale : 1);
    canvas.addEventListener("webglcontextlost", function (e) {
      e.preventDefault();
      self.ready = false;
      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      self.fail();
    });
    this.canvas = canvas; this.gl = gl;
    host.appendChild(canvas);
    this.ready = true; this.dirty = true;
  };

  // No drawing here: step aside, and let the page show what is inside the div instead.
  Illo.prototype.fail = function () {
    this.dead = true;
    this.host.classList.remove("is-live");
    this.host.classList.add("is-off");
  };

  Illo.prototype.resize = function () {
    var r = this.host.getBoundingClientRect();
    var res = Math.max(1, Math.min(parseFloat(this.host.getAttribute("data-illo-res")) || 1, 1.5));   // data-illo-res="1.5": extra pixels for a small scene, for cleaner inner edges
    var dpr = Math.max(1.5, Math.min(window.devicePixelRatio || 1, 2)) * res * quality;   // never below 1.5: the extra pixels smooth the edges
    var w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (w !== this.w || h !== this.h) {
      this.w = w; this.h = h;
      this.canvas.width = w; this.canvas.height = h;
      this.gl.viewport(0, 0, w, h);
    }
    this.gl.uniform1f(this.u.uPad, r.height ? this.pad / r.height * 2 : 0);   // the left gap, in half stage heights
    this.dirty = false;
    this.fresh = true;   // a resized canvas is blank until drawn
  };

  var PERIOD = 7.5, HOLD = 2.3;   // by itself, the act plays for HOLD seconds every PERIOD

  Illo.prototype.frame = function (dt) {
    if (!this.ready || this.dead || !this.visible) return false;
    if (this.dirty) this.resize();
    var gl = this.gl, u = this.u;
    var dk = this.darkArea && this.darkArea.matches(":hover") ? 1 : 0;
    if (this.darkArea) {
      // by the clock, not by frames, so the fade keeps time with the card's own colour change
      var nowT = window.performance.now(), gone = Math.min(1, (nowT - (this.darkT || nowT)) / 1000);
      this.darkT = nowT;
      if (reduceMotion || this.hold) this.dark = dk;
      else this.dark += (dk - this.dark) * (1 - Math.exp(-gone * 6));
    }
    if (!reduceMotion && !this.hold) {   // .hold: the lab page poses a scene by hand
      this.time += dt;
      this.clock += dt;
      var target = this.hover ? 1 : ((this.clock % PERIOD) > PERIOD - HOLD ? 1 : 0);
      if (this.hover) this.clock = 0;   // after the mouse leaves, wait a full pause before the next act
      // a spring: quick, with a very small overshoot, so the move lands rather than stops
      var steps = Math.max(1, Math.ceil(dt / 0.008)), h = dt / steps;
      for (var i = 0; i < steps; i++) {
        this.actV += ((target - this.act) * 30 - this.actV * 9) * h;
        this.act += this.actV * h;
      }
      var k = 1 - Math.exp(-dt * 5.5);
      this.px += (this.tx - this.px) * k;
      this.py += (this.ty - this.py) * k;
    }
    // At rest the motion is slow: draw every other frame. Under the pointer or mid-act, every frame.
    var busy = this.hover || Math.abs(this.actV) > 0.02 || Math.abs(this.tx - this.px) + Math.abs(this.ty - this.py) > 0.004 || Math.abs(dk - this.dark) > 0.004;
    this.odd = !this.odd;
    if (!busy && this.odd && this.shown && !this.fresh) return true;
    this.fresh = false;
    gl.uniform2f(u.uRes, this.w, this.h);
    gl.uniform1f(u.uTime, this.time);
    gl.uniform2f(u.uPtr, this.px, this.py);
    gl.uniform1f(u.uAct, this.act);
    gl.uniform1f(u.uDark, this.dark);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!this.shown) { this.shown = true; this.host.classList.add("is-live"); }
    return true;
  };

  function tick(now) {
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    var raw = now - last;
    last = now;
    var drew = 0;
    for (var i = 0; i < live.length; i++) if (live[i].frame(dt)) drew++;
    // Slow frames, several in a row: draw fewer pixels.
    if (drew && raw > 30) {
      if (++slow > 24 && quality > 0.67) { quality = Math.max(0.67, quality * 0.82); slow = 0; live.forEach(function (x) { x.dirty = true; }); }
    } else if (slow > 0) slow--;
    if (drew && !reduceMotion && !document.hidden) window.requestAnimationFrame(tick);
    else running = false;
  }
  function start() {
    if (running || document.hidden) return;
    running = true;
    last = window.performance.now();
    window.requestAnimationFrame(tick);
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) start(); });

  hosts.forEach(function (host, i) { live.push(new Illo(host, i)); });
  window.WAAWIllo = { list: live };   // for the lab page and for checks
})();
