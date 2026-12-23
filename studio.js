import { ease, lidTransform } from './timeline.mjs';
import { displayRenderer } from './monitor.mjs';

// The hinge and display use the same model-space coordinates as the native SceneKit rig.
const vertex = `#version 300 es
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec3 material;
layout(location=3) in vec2 uv;
uniform vec4 camera; // lid, yaw, elevation, zoom
uniform vec4 hinge; // rigid transform in the YZ plane
uniform vec4 framing; // clip-space scale and offset
uniform vec4 target; // model-space focus point and opening camera weight
out vec3 objectPoint;
out float chassisDepth;
out vec2 lightUV;
flat out float isLid;
out float closing;
out vec3 n;
out vec3 ray;
out vec2 screen;
out vec2 finish;
mat2 rotate(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
void main(){
  vec3 p=position/10000.;
  n=normal;
  closing=smoothstep(.65,1.90,camera.x);
  objectPoint=p;
  isLid=material.x;
  // Reproject the Cycles lighting pass in object space. The reference camera
  // stays fixed to the chassis while the live camera dollies around it.
  vec3 ref=p;
  ref.y-=1.19;
  ref.yz=rotate(.158)*ref.yz;
  lightUV=.5+ref.xy*vec2(4.69,-4.69/.7)/(21.-ref.z);
  if(material.x>.5){
    mat2 turn=mat2(hinge.x,hinge.y,-hinge.y,hinge.x);
    p.yz=turn*p.yz+hinge.zw;
    n.yz=turn*n.yz;
  }
  // The rear hinge sleeve in the source rig includes a piece of the
  // open display trim. Let it retract into the hinge as the lid folds.
  if (isLid<.5 && p.z< -1.25) {
    p.z=mix(p.z,-1.235,closing);
    p.y=mix(p.y,min(.161,p.y),closing);
  }
  chassisDepth=p.z;
  p.y-=1.19;
  p.xz=rotate(camera.y)*p.xz;
  n.xz=rotate(camera.y)*n.xz;
  p.yz=rotate(camera.z)*p.yz;
  n.yz=rotate(camera.z)*n.yz;
  float distanceToCamera=mix(12.5,44.,smoothstep(-.08,.02,camera.z));
  distanceToCamera=mix(distanceToCamera,21.,smoothstep(.035,.26,camera.z));
  // Orbit and scroll cross the same elevations at different focal lengths.
  // Approach the hero lens directly without passing through the close-up lens.
  if(target.w>0.) distanceToCamera=mix(12.5,21.,target.w);
  ray=vec3(0.,0.,distanceToCamera)-p;
  finish=material.yz;
  screen=uv;
  // Lift the base as the camera looks down. Extra canvas space keeps rotating corners in frame.
  p.y+=max(0.,camera.z-.067)*.66*(1.-target.w);
  if(target.w>0.){
    // Project the point of interest through the same lens as the mesh.
    // At macro scale even a small difference in depth makes the lip drift.
    vec3 focus=target.xyz-vec3(0.,1.19,0.);
    focus.xz=rotate(camera.y)*focus.xz;
    focus.yz=rotate(camera.z)*focus.yz;
    p.xy-=focus.xy*ray.z/(distanceToCamera-focus.z);
  }
  gl_Position=vec4(p.xy*vec2(9.72/1.12,14.14/1.28)*camera.w*(distanceToCamera/21.),-p.z,ray.z);
  gl_Position.xy=gl_Position.xy*framing.xy+framing.zw*ray.z;
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 n;
in vec3 ray;
in vec2 screen;
in vec2 finish;
in vec3 objectPoint;
in float chassisDepth;
in vec2 lightUV;
flat in float isLid;
in float closing;
uniform sampler2D lightMap;
uniform sampler2D wallpaper;
uniform sampler2D panel;
uniform sampler2D desktop;
uniform sampler2D clockFace;
uniform sampler2D login;
uniform sampler2D player;
uniform sampler2D keys;
uniform sampler2D padlock;
uniform vec2 unlock;
uniform float backlight;
uniform float scanPhase;
uniform vec4 camera;
uniform vec4 hinge;
uniform vec2 panelSize;
uniform float expansion;
uniform float checking;
uniform float playerOpacity;
uniform float matched;
uniform bool activityDeck;
uniform bool expandedPanel;
uniform vec4 target;
out vec4 pixel;

vec3 over(vec3 base, vec4 layer,float amount){
  return mix(base,layer.rgb,layer.a*amount);
}
float roundedBox(vec2 p,vec2 halfSize,float radius){
  vec2 q=abs(p)-halfSize+radius;
  return length(max(q,0.))+min(max(q.x,q.y),0.)-radius;
}
float sq(float v){return v*v;}
vec3 displayColor(){
  // The GLB's texture is padded on all four sides. Map the active pixels,
  // including the camera shoulders, onto a 1512 x 982 point desktop.
  vec2 uv=(screen-.0065)/.987;
  vec2 pt=uv*vec2(1512.,982.);
  // The lock screen centers the bridge farther to the right than Finder.
  vec2 wall=(uv-.5)*vec2(.812,1.)+vec2(mix(.549,.465,unlock.x),.5);
  vec3 photo=texture(wallpaper,wall,-.42).rgb;
  vec3 desk=photo;
  if(unlock.y>0.){
    float transition=1.-unlock.y;
    vec2 pos=uv+vec2(0.,uv.y<.5?.036:-.086)*transition;
    vec4 chrome=texture(desktop,clamp(pos,0.,1.),-.28);
    float mask=step(0.,pos.y)*step(pos.y,1.);
    if(pos.y>.91){
      float dock=roundedBox((pos-.5)*vec2(1512.,982.)-vec2(0.,450.5),vec2(399.,32.5),22.);
      desk=mix(desk,textureLod(wallpaper,wall,4.).rgb,.76*unlock.y*(1.-smoothstep(-1.,1.,dock)));
    }
    desk=over(desk,chrome,unlock.y*mask);
  }
  if(unlock.x>0.){
    float lift=1.-unlock.x;
    vec3 lock=photo*.90;
    lock=over(lock,texture(login,uv),1.);
    // Hold the clock behind the lower edge of the expanding panel.
    vec2 timeUV=(pt-vec2(756.,182.-50.*lift))/vec2(354.,174.)+.5;
    lock=over(lock,texture(clockFace,clamp(timeUV,0.,1.)),1.);
    vec2 card=(pt-vec2(756.,645.-24.*lift))/(1.-.06*lift);
    float sdf=roundedBox(card,vec2(202.,88.7),28.);
    if(playerOpacity>0. && sdf<32.){
      lock*=1.-.22*exp(-max(sdf,0.)*.09);
      vec2 q=card/vec2(404.,177.33)+.5;
      vec3 frost=textureLod(wallpaper,wall,5.).rgb*.74;
      vec3 music=over(frost,texture(player,clamp(q,0.,1.)),1.);
      lock=mix(lock,music,playerOpacity*(1.-smoothstep(-1.,.5,sdf)));
    }
    if(checking>0.){
      vec2 halfSize=mix(vec2(82.,16.),vec2(114.,69.5),checking);
      float shadow=roundedBox(pt-vec2(756.,halfSize.y+6.),halfSize,28.*checking);
      lock*=1.-.31*checking*exp(-max(0.,shadow)*.06);
    }
    desk=mix(desk,lock,unlock.x);
    vec2 pin=(pt-vec2(756.,0.))/vec2(252.,32.)+vec2(.5,0.);
    if(abs(pin.x-.5)<.5&&pin.y<=1.) {
      float pinOpacity=unlock.x*(1.-checking);
      if(target.w>0.){
        // Fade the small lock away before the scan, never after the check.
        pinOpacity*=1.-smoothstep(0.,.44,checking);
        pinOpacity*=1.-smoothstep(.48,.5,abs(pin.x-.5));
        if(scanPhase>=1.) pinOpacity=0.;
      }
      desk=over(desk,texture(padlock,pin),pinOpacity);
    }
  }
  // Let the two music wings open around the physical camera. The timer
  // and agent are separate pills, so reveal them without stretching their text.
  if(activityDeck){
    vec2 d=pt-vec2(756.,0.);
    float side=smoothstep(.35,1.,expansion);
    bool satellite=abs(d.x)>119.;
    float amount=satellite?side:smoothstep(0.,.6,expansion);
    d.y-=satellite?(1.-side)*8.:0.;
    vec2 coord=d/panelSize+vec2(.5,0.);
    if(coord.x>=0.&&coord.x<=1.&&coord.y>=0.&&coord.y<=1.){
      vec4 strip=texture(panel,coord);
      desk=over(desk,strip,amount);
    }
    return desk;
  }
  if(expandedPanel){
    // Both AppKit exports have 45 pt side rails and a 43 pt tab row.
    // Grow the black surface from the camera, keeping glyphs at native scale.
    vec2 d=pt-vec2(756.,0.);
    vec2 body=panelSize-vec2(90.,43.);
    vec2 halfSize=.5*mix(vec2(164.,32.),body,expansion);
    float radius=mix(6.,21.,expansion);
    float edge=roundedBox(vec2(d.x,max(0.,d.y-halfSize.y)),halfSize,radius);
    float reveal=smoothstep(.52,.98,expansion);
    float rail=smoothstep(.78,1.,expansion);
    bool isLeft=d.x<-body.x*.5;
    bool isRight=d.x>body.x*.5;
    bool isBottom=d.y>body.y;
    bool outside=isLeft || isRight || isBottom;
    // Slide each capsule dock outward from behind the island's corresponding edge.
    vec2 railShift=vec2(isLeft ? -14.*(1.-rail) : (isRight ? 14.*(1.-rail) : 0.),
                        isBottom ? 10.*(1.-rail) : 0.);
    vec2 q=(d+railShift)/panelSize+vec2(.5,0.);
    vec4 layer=texture(panel,clamp(q,0.,1.));
    if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))) return desk;
    // Keep emerging side/bottom docks strictly outside the island body contour.
    float surface=1.-smoothstep(-.7,.7,edge);
    float outsideMask=outside ? (1.-surface)*rail : 0.;
    float alpha=outside ? outsideMask : surface;
    vec3 frost=textureLod(wallpaper,wall,4.).rgb;
    vec3 glass=mix(desk,frost,.72*layer.a*alpha);
    vec3 color=over(glass,layer,1.);
    return mix(desk,outside ? color : color*reveal,alpha);
  }
  vec2 size=mix(vec2(164.,32.),panelSize,expansion);
  vec2 q=(pt-vec2(756.,0.))/size+vec2(.5,0.);
  // Keep the native glyph round inside the shallower lock-screen panel.
  if(checking>0. && abs(q.x-.5)<.26){
    float scale=1.24+.12*(1.-checking);
    q.x=clamp((q.x-.5)*scale+.5,.18,.82);
    q.y-=.022*(1.-smoothstep(.65,1.,q.y));
  }
  vec2 dx=dFdx(q),dy=dFdy(q);
  if(expansion>0. && abs(q.x-.5)<=.5 && q.y<=1.){
    vec4 island=textureGrad(panel,q,dx,dy);
    if(target.w>0. && checking>0.) {
      // A soft pass of light follows the green face glyph into the check.
      if(scanPhase<1.){
        float sweep=exp(-sq((q.y-mix(.19,.77,scanPhase))/.092));
        island.rgb*=(1.+.38*sweep)*(1.-smoothstep(.86,1.,scanPhase));
      } else if(q.y>.72){
        island.rgb*=smoothstep(.38,.89,matched);
      }
    }
    if((matched>0. || scanPhase>=1.) && q.y<.72){
      // Reveal the ring clockwise and draw the check from left to right.
      vec2 point=(q-vec2(.5,.49))*vec2(252.,174.);
      float arc=fract(atan(point.x,-point.y)/6.2831853+1.);
      float progress=length(point)>25. ? arc : .32+.64*smoothstep(-18.,18.,point.x);
      island.rgb*=smoothstep(progress-.07,progress,matched);
    }
    island.rgb*=smoothstep(.48,.95,expansion);
    desk=over(desk,island,smoothstep(0.,.25,expansion));
  }
  return desk;
}
void main(){
  vec3 view=normalize(ray);
  vec3 normal=normalize(n);
  if(finish.y>.5){
    vec3 desk=displayColor();
    float facing=clamp(dot(normal,view),0.,1.);
    float glass=.019*smoothstep(.54,1.,screen.x*.4+screen.y*.75);
    // The display is dark glass until the lid has cleared the base.
    float reflection=.025+.043*exp(-sq((screen.x-.32+.45*screen.y-.40*facing)*3.));
    if(backlight<1.){
      // Reflect the deck in the dark glass, fading at the keyboard edges.
      // Undo the camera tilt before intersecting the ray with the key plane.
      vec3 reflected=reflect(-view,normal);
      float c=cos(camera.z), s=sin(camera.z);
      reflected.yz=mat2(c,-s,s,c)*reflected.yz;
      vec3 point=objectPoint;
      point.yz=mat2(hinge.x,hinge.y,-hinge.y,hinge.x)*point.yz+hinge.zw;
      if(reflected.y<-.01){
        vec2 hit=point.xz+reflected.xz*(.162-point.y)/reflected.y;
        vec2 uv=(hit+vec2(1.4,.98))/vec2(2.8,1.12);
        float coverage=smoothstep(0.,.08,uv.y)*smoothstep(0.,.08,1.-uv.y);
        reflection+=coverage*(.022+.14*textureLod(keys,uv,2.6).r);
      }
      reflection+=.05*exp(-sq((facing-.44+.36*screen.y)*9.));
    }
    vec3 lit=desk*(.2+.8*smoothstep(.1,.93,facing));
    pixel=vec4(mix(vec3(reflection),lit,backlight)+glass,1.);
    return;
  }
  vec3 r=reflect(-view,normal);
  float metal=finish.x/255.;
  float edge=pow(1.-abs(dot(normal,view)),3.);
  vec3 p=objectPoint;
  float top=smoothstep(.8,.98,normal.y);
  float softbox=exp(-sq((r.x+.36)*3.))+.55*exp(-sq((r.x-.71)*5.));
  float rim=pow(abs(r.x),12.)+.7*pow(max(0.,r.y),18.);
  float light=.43+.49*max(0.,dot(normal,normalize(vec3(-.58,.87,.55))));
  float key=.58+.34*smoothstep(-1.7,1.8,p.x)+.49*exp(-sq((p.x+1.33)*1.6));
  float value=metal*light*mix(1.,key,top);
  value+=smoothstep(.035,.17,metal)*(.38*rim+.32*edge+.17*softbox*(1.-top));
  if(isLid<.5 && p.z>-1.17){
    vec4 bake=texture(lightMap,lightUV);
    float coverage=bake.a*smoothstep(.01,.19,dot(normal,view)+top);
    value=mix(value,bake.g,.93*coverage);
    // Bevel, deck and keyboard have distinct finishes, independent of lid angle.
    float isDeck=smoothstep(.145,.162,p.y)*top;
    if(abs(p.x)<1.392 && p.z>-.99 && p.z<.15){
      vec2 keyUV=(p.xz+vec2(1.4,.98))/vec2(2.8,1.12);
      float ink=texture(keys,keyUV).r;
      float cap=smoothstep(.158,.163,p.y);
      value+=.86*ink*cap*top;
    }else{
      float falloff=.62+.38*smoothstep(-1.09,.34,p.z);
      value=mix(value,(.106+.073*key+.024*p.z)*falloff,isDeck*(1.-coverage));
      if(abs(p.x)>1.43&&abs(p.x)<1.76&&p.z>-.95&&p.z<.113){
        vec2 holes=fract(p.xz*109.)-.5;
        float detail=1.-smoothstep(.004,.015,fwidth(p.z));
        value*=.77+.17*detail-.56*detail*(1.-smoothstep(.22,.39,length(holes)));
      }
    }
  }
  // The front lip is a turned aluminium edge. Reflect two tall strip
  // lights into the corners, with a softer roll-off on the central cut.
  if(isLid<.5 && p.z>1.17){
    float h=clamp((.165-p.y)/.136,0.,1.);
    float side=1.774-abs(p.x);
    float band=.27+.058*exp(-sq(p.x*.86))-.189*smoothstep(.19,.72,h);
    band+=.106*exp(-sq((h-.90)*12.))-.074*smoothstep(.94,1.,h);
    band*=.36+.64*smoothstep(.003,.145,side);
    band+=.50*exp(-sq((side-.046)*50.))*(1.-smoothstep(.33,.92,h));
    float scoop=1.-smoothstep(.265,.282,abs(p.x)+.054*h);
    band+=scoop*(.285-.37*h)*(1.-smoothstep(.20,.42,h));
    band-=.18*exp(-sq((abs(p.x)+.054*h-.278)*120.))*(1.-smoothstep(.20,.4,h));
    value=mix(value,band,smoothstep(1.17,1.205,p.z)*(1.-top));
  }
  if(closing>0.){
    // Sample one broad studio light in chassis space, after hinge rotation.
    // Both halves meet the same reflection along the seam. Only the bevels
    // and the downward curve of the base should change its intensity.
    float u=abs(p.x);
    float corner=exp(-sq((u-1.742)/.023));
    float keyLight=exp(-sq((p.x+.48*chassisDepth+1.28)*.8));
    float fillLight=exp(-sq((p.x+.32*chassisDepth-1.68)*1.38));
    float alloy=.169+.135*keyLight+.082*fillLight;
    float edgeLight=alloy*.88+.125*corner;
    if(isLid>.5){
      float bevel=.37*pow(max(0.,normal.y),8.)*length(normal.xz);
      bevel+=.10*exp(-sq((u-1.77)*140.))*smoothstep(.45,.96,normal.y);
      float shell=mix(edgeLight,alloy,smoothstep(.60,.965,normal.y))+bevel;
      // Inlaid polished mark on the back, isolated from the glass and gasket.
      if(metal<.035 && u<.2 && p.y>1.0 && p.y<1.70){
        shell=.012+.054*smoothstep(-.21,.15,p.x+.38*(p.y-1.35));
      }
      if(metal>.1 || normal.y>.55) value=mix(value,shell,closing);
    }else{
      float wall=smoothstep(1.65,1.747,u)*(1.-smoothstep(1.12,1.22,p.z));
      float base=edgeLight*(.26+.74*smoothstep(.049,.129,p.y));
      base+=.066*exp(-sq((p.y-.061)/.009));
      float side=base;
      // Ports are recessed, with a fine chamfer at the machined opening.
      side*=.09+.91*smoothstep(1.766,1.773,u);
      side+=.28*exp(-sq((u-1.772)/.0014))*(1.-smoothstep(.78,1.,abs(normal.x)));
      value=mix(value,side,wall*closing);
      // Preserve a narrow reflection inside the thumb recess.
      float cut=1.-smoothstep(.258,.28,u+.40*(.165-p.y));
      float lip=base+.098*cut*smoothstep(.122,.157,p.y);
      value=mix(value,lip,closing*smoothstep(1.17,1.21,p.z)*(1.-top));
    }
  }
  // Black glass, hinge trim, and the recessed lens on the lid.
  if(isLid>.5 && p.z < -1.25 && metal<.05 && normal.z>.7){
    float chin=1.-smoothstep(.22,.27,p.y);
    value+=chin*(.025+.035*smoothstep(.17,.23,p.y));
    vec2 lens=(p.xy-vec2(0.,2.334))/.014;
    float radius=length(lens);
    value+=.035*exp(-sq((radius-.78)*6.))+.063*exp(-sq(radius*1.9));
  }
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
  if(target.w>0. && metal>.1){
    // A narrow strip box sweeps across the milled recess and the rear
    // enclosure as they rotate past the lens. Fade it out on approach.
    float strip=exp(-sq((p.x+.22+1.65*r.x+.22*chassisDepth)*1.65));
    float highlight=.09*strip;
    if(isLid<.5 && p.z>1.20){
      float depth=.162-p.y;
      float lip=.271-abs(p.x)-.41*depth;
      float cut=smoothstep(-.005,.006,lip)*(1.-smoothstep(.014,.045,depth));
      float bevel=exp(-sq(lip/.005))*(1.-smoothstep(.008,.036,depth));
      highlight+=cut*(.12+.22*strip)+bevel*(.32*strip-.09);
      highlight+=.12*exp(-sq(depth/.0018));
    }
    value+=target.w*highlight;
  }
  vec3 color=vec3(.998,.975,1.)*value+grain*.014;
  pixel=vec4(color,1.);
}`;

async function withRetry(task, attempts = 3) {
  let lastError;
  for (let i = 0; i < attempts; i++) {
    try {
      return await task();
    } catch (err) {
      lastError = err;
      if (i + 1 < attempts) {
        await new Promise((resolve) => setTimeout(resolve, 400 * (i + 1) ** 2));
      }
    }
  }
  throw lastError;
}

async function loadGeometry(onProgress) {
  return withRetry(async () => {
    const response = await fetch('assets/studio.mesh');
    if (!response.ok) throw new Error('Model unavailable');
    onProgress?.();
    let stream = response.body;
    if (onProgress && stream && typeof TransformStream === 'function') {
      let lastPing = 0;
      stream = stream.pipeThrough(
        new TransformStream({
          transform(chunk, controller) {
            const now = performance.now();
            if (now - lastPing >= 250) {
              lastPing = now;
              onProgress();
            }
            controller.enqueue(chunk);
          },
        }),
      );
    }
    const decoded = stream.pipeThrough(new DecompressionStream('gzip'));
    const buffer = await new Response(decoded).arrayBuffer();
    onProgress?.();
    return buffer;
  });
}

function makeProgram(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  return program;
}

function renderer(gl, data, images) {
  let drawDisplay;
  const program = makeProgram(gl, vertex, fragment);
  gl.enable(gl.DEPTH_TEST);
  gl.activeTexture(gl.TEXTURE0);
  const location = (key) => gl.getUniformLocation(program, key);
  const split = 4 + new DataView(data).getUint32(0, true) * 16;
  const indices = new Uint32Array(data, split);
  for (const [target, buffer] of [
    [gl.ARRAY_BUFFER, new Uint8Array(data, 4, split - 4)],
    [gl.ELEMENT_ARRAY_BUFFER, indices],
  ]) {
    gl.bindBuffer(target, gl.createBuffer());
    gl.bufferData(target, buffer, gl.STATIC_DRAW);
  }
  // 16 bytes per vertex, paired with tools/pack_model.py.
  [
    [3, gl.SHORT, false, 0],
    [3, gl.BYTE, true, 6],
    [3, gl.UNSIGNED_BYTE, false, 9],
    [2, gl.UNSIGNED_SHORT, true, 12],
  ].forEach(([size, type, normalized, offset], index) => {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, type, normalized, 16, offset);
  });
  const anisotropy = gl.getExtension('EXT_texture_filter_anisotropic');
  const textures = {};
  function upload(key) {
    if (textures[key]) return textures[key];
    const image = images[key];
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (anisotropy && (key === 'keys' || key === 'lightMap')) {
      const max = gl.getParameter(anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT);
      gl.texParameterf(gl.TEXTURE_2D, anisotropy.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(4, max));
    }
    gl.generateMipmap(gl.TEXTURE_2D);
    textures[key] = texture;
    return texture;
  }
  [
    'wallpaper',
    'desktop',
    'clockFace',
    'login',
    'player',
    'keys',
    'padlock',
    'lightMap',
    'panel',
  ].forEach((key, unit) => {
    gl.uniform1i(location(key), unit);
    gl.activeTexture(gl.TEXTURE0 + unit);
    if (key !== 'panel') upload(key === 'clockFace' ? 'clock' : key);
  });
  gl.activeTexture(gl.TEXTURE8);
  for (const key of ['scan', 'match', 'controls']) upload(key);
  const camera = location('camera'),
    focus = location('target'),
    hinge = location('hinge'),
    framing = location('framing'),
    unlock = location('unlock'),
    backlight = location('backlight'),
    scanPhase = location('scanPhase'),
    checking = location('checking'),
    playerOpacity = location('playerOpacity'),
    matchedProgress = location('matched'),
    deck = location('activityDeck'),
    expanded = location('expandedPanel'),
    size = location('panelSize'),
    expand = location('expansion');

  // Keep the drawing buffer viewport-sized even when the laptop extends well beyond the frame.
  return (
    {
      pose,
      target,
      x,
      y,
      width,
      screen,
      amount,
      locked,
      desktop,
      player,
      matched,
      power = 1,
      scanPhase: phase = 0,
      display,
    },
    w,
    h,
  ) => {
    const image = images[screen];
    const points = image.naturalWidth / 3;
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (display) {
      if (!drawDisplay) {
        drawDisplay = displayRenderer(gl, makeProgram);
        for (const [i, key] of displayImages.entries()) {
          gl.activeTexture(gl.TEXTURE0 + 9 + i);
          upload(key);
        }
        gl.activeTexture(gl.TEXTURE8);
      }
      drawDisplay(display, w, h);
      gl.useProgram(program);
    }
    gl.bindTexture(gl.TEXTURE_2D, upload(screen));
    gl.uniform4fv(camera, pose);
    gl.uniform4fv(focus, target ?? [0, 0, 0, 0]);
    gl.uniform4fv(hinge, lidTransform(pose[0]));
    gl.uniform4f(
      framing,
      (1.12 * width) / w,
      (1.28 * width) / 1.455 / h,
      (x * 2) / w - 1,
      1 - (y * 2) / h,
    );
    const face = screen === 'scan' || screen === 'match';
    gl.uniform2f(size, face ? 258 : points, face ? 139 : image.naturalHeight / 3);
    gl.uniform1i(deck, screen === 'notched' ? 1 : 0);
    gl.uniform1i(expanded, screen === 'controls' || screen === 'agents' ? 1 : 0);
    gl.uniform1f(checking, face ? amount : 0);
    gl.uniform1f(playerOpacity, player);
    gl.uniform1f(matchedProgress, screen === 'match' ? matched : 0);
    gl.uniform2f(unlock, locked, desktop);
    gl.uniform1f(backlight, power);
    gl.uniform1f(scanPhase, phase);
    gl.uniform1f(expand, amount);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
  };
}

const displayImages = ['studio-display', 'monitor', 'floating'];
const openingImages = [
  'wallpaper', 'controls', 'scan', 'match', 'desktop', 'clock', 'login', 'keys', 'lightMap', 'padlock', 'player',
];
const extraImages = ['agents', 'voice', 'shelf', 'notched', ...displayImages];

async function loadImage(name, onProgress) {
  const file = { wallpaper: 'golden-gate', lightMap: 'light' }[name] ?? name;
  const image = await withRetry(async () => {
    const img = new Image();
    img.src = 'assets/' + file + '.webp';
    await img.decode();
    return img;
  });
  onProgress?.();
  if (name !== 'studio-display') return image;
  const plate = document.createElement('canvas');
  plate.width = 1876;
  plate.height = 1600;
  plate.getContext('2d').drawImage(image, 0, 0, plate.width, plate.height);
  return plate;
}

export async function studio(canvas, refresh, { deferExtras = false, onProgress } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!gl) throw new Error('WebGL unavailable');
  const images = {};
  const load = async (name) => { images[name] = await loadImage(name, onProgress); };
  // Offline renderers need every pose immediately. The website can start
  // before later feature panels and the external display finish downloading.
  const required = deferExtras ? openingImages : [...openingImages, ...extraImages];
  const [mesh] = await Promise.all([loadGeometry(onProgress), ...required.map(load)]);
  onProgress?.();
  let draw = renderer(gl, mesh, images);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    draw = null;
    refresh();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    draw = renderer(gl, mesh, images);
    refresh();
  });
  if (deferExtras) {
    for (const key of extraImages) {
      // If a preview is requested early (or an image fails), its CSS fallback
      // remains available without interrupting the rest of the tour.
      load(key).then(refresh, () => {});
    }
  }
  const limit = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
  return (state, w, h) => {
    if (!draw || !images[state.screen]) return false;
    if (state.display && !displayImages.every((key) => images[key])) return false;
    const scale = Math.min(devicePixelRatio, 3, limit / Math.max(w, h), Math.sqrt(9437184 / (w * h)));
    const width = Math.round(w * scale),
      height = Math.round(h * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    draw(state, w, h);
    return true;
  };
}

// The prerendered fallback follows the same positions and screen changes as the WebGL rig.
export function flatStudio(
  flat,
  { x, y, width, pose, closed, screen, amount, locked, desktop, player },
) {
  const image = flat.querySelector('img');
  if (image.dataset.key !== screen) {
    image.dataset.key = screen;
    image.src = 'assets/' + screen + '.webp';
    image.onload = () => (image.style.width = (image.naturalWidth / (3 * 1512)) * 100 + '%');
    if (image.complete) image.onload();
  }
  const face = screen === 'scan' || screen === 'match';
  flat.classList.toggle('checking', face);
  flat.style.setProperty('--player', player);
  image.style.transform = 'scale(' + amount + ')';
  const scale = (width * pose[3]) / 1000;
  const lid = flat.nextElementSibling;
  const folded = ease(closed, 0.82, 0.975);
  lid.style.opacity = folded;
  lid.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-22.22222%) scale(${scale})`;
  flat.style.opacity = 1 - folded;
  // Compensate for the perspective change between the hero and close-up cameras.
  const lift = 49 * ease(pose[2], -0.081, 0.02) * (1 - closed);
  flat.style.transform = `translate3d(${x}px,${y + (270 - lift) * scale}px,0) translate(-50%,-91.53846%) scale(${scale}) scaleY(var(--lid))`;
  flat.style.setProperty('--lid', Math.max(0.065, Math.cos(pose[0] - 0.43)));
  flat.style.setProperty('--lock', locked);
  flat.style.setProperty('--desktop', desktop);
}
