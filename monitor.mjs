// Model space matches tools/display.mjs. X and Y run along the front glass,
// positive Z points toward the viewer. All dimensions are in 1/938 panel widths.
export function displayMesh() {
  const data = [];
  function quad(a, b, c, d, material) {
    for (const point of [a, b, c, a, c, d]) data.push(...point, material);
  }
  // Extrude the housing along a rounded perimeter. Its front remains flush
  // with the independently lit LCD. A separate dark band surrounds the glass.
  const ring = [];
  for (const [x, y, start] of [
    [930, 538, 0],
    [8, 538, 1],
    [8, 8, 2],
    [930, 8, 3],
  ]) {
    for (let j = 0; j <= 8; j++) {
      const a = ((start + j / 8) * Math.PI) / 2;
      ring.push([x + 8 * Math.cos(a), y + 8 * Math.sin(a)]);
    }
  }
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i],
      b = ring[(i + 1) % ring.length];
    data.push(469, 273, 0, 0, ...a, 0, 0, ...b, 0, 0);
    quad([...a, 0], [...b, 0], [...b, -4], [...a, -4], 1);
    quad([...a, -4], [...b, -4], [...b, -47], [...a, -47], 2);
  }

  // Bend the support into the foot. Each cross section supplies both the
  // front reflection and the edges that become visible as the display turns.
  // Each entry gives the inside and outside of an 11-unit aluminium section.
  const path = [[500, -104, 500, -115]];
  for (let i = 0; i <= 12; i++) {
    const a = (Math.PI * i) / 24;
    path.push([
      777 + 10 * Math.sin(a),
      -94 - 10 * Math.cos(a),
      777 + 21 * Math.sin(a),
      -94 - 21 * Math.cos(a),
    ]);
  }
  path.push([787, 140, 798, 140]);
  for (let i = 1; i < path.length; i++) {
    const [y, z, ay, az] = path[i - 1],
      [v, w, by, bz] = path[i];
    const left = 354.5,
      right = 583.5;
    quad([left, y, z], [right, y, z], [right, v, w], [left, v, w], i === path.length - 1 ? 3 : 4);
    for (const x of [left, right]) {
      quad([x, y, z], [x, v, w], [x, by, bz], [x, ay, az], 2);
    }
  }
  quad([354.5, 787, 140], [583.5, 787, 140], [583.5, 798, 140], [354.5, 798, 140], 4);
  // Inside surface of the cable opening.
  for (let i = 0; i < 32; i++) {
    const arc = (j) => [
      469 + 31 * Math.cos((j * Math.PI) / 32),
      558.5 + 31 * Math.sin((j * Math.PI) / 32),
    ];
    const a = arc(i),
      b = arc(i + 1);
    quad([...a, -104], [...b, -104], [...b, -115], [...a, -115], 1);
  }
  return new Float32Array(data);
}

const vertex = `#version 300 es
layout(location=0) in vec4 point;
uniform vec4 frame; // model to clip space
uniform float turn;
out vec3 local;
flat out int part;
void main(){
  local=point.xyz;
  part=int(point.w);
  vec3 p=local-vec3(469.,400.,0.);
  float a=-.86*turn;
  p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
  float w=1.-p.z*turn/2500.;
  gl_Position=vec4(p.xy*frame.xy+w*frame.zw,.65*w-p.z/1800.,w);
}`;

const fragment = `#version 300 es
precision highp float;
in vec3 local;
flat in int part;
uniform sampler2D finishMap;
uniform sampler2D wallpaper;
uniform sampler2D desktop;
uniform sampler2D activity;
uniform float power;
uniform float turn;
uniform float visibility;
out vec4 pixel;

vec3 panel(vec2 uv){
  vec2 pos=(uv-.5)*vec2(.9375,1.)+vec2(.51625,.5);
  vec3 photo=texture(wallpaper,pos,-.42).rgb;
  vec4 chrome=texture(desktop,uv,-.28);
  vec3 screen=mix(photo,chrome.rgb,chrome.a);
  float open=smoothstep(.45,1.,power);
  vec2 strip=(uv-vec2(.5,0.))*vec2(1920./308.,1080./28.)+vec2(.5,0.);
  strip.y+=1.-open;
  vec4 deck=texture(activity,clamp(strip,0.,1.));
  if(strip.x>=0. && strip.x<1. && strip.y<1.) screen=mix(screen,deck.rgb,deck.a*open);
  return mix(vec3(.019),screen,smoothstep(.0,.86,power));
}

void main(){
  vec2 uv=local.xy/vec2(938.,800.);
  vec3 rgb;
  if(part==0){
    vec2 screen=(local.xy-21.)/vec2(896.,504.);
    if(all(greaterThanEqual(screen,vec2(0.))) && all(lessThanEqual(screen,vec2(1.))))
      rgb=panel(screen);
    else rgb=texture(finishMap,uv).rgb;
    float sweep=(uv.x-.15-turn*1.7)+.34*uv.y;
    rgb+=turn*.17*exp(-sweep*sweep*14.);
  }else if(part==1){
    rgb=vec3(.09,.09,.1);
  }else if(part==2){
    float edge=abs(normalize(cross(dFdx(local),dFdy(local))).x);
    float light=.39+.34*edge+.10*sin(local.y*.008+turn*4.);
    rgb=vec3(.99,1.,1.02)*light;
  }else if(part==3){
    rgb=vec3(.53,.54,.55);
  }else{
    if(local.y<546.) uv.y=546.5/800.;
    if(length(vec2(local.x-469.,max(0.,local.y-558.5)))<31.) discard;
    rgb=texture(finishMap,uv).rgb*(1.-.20*turn);
  }
  pixel=vec4(rgb*visibility,1.);
}`;

export function displayRenderer(gl, makeProgram) {
  const program = makeProgram(gl, vertex, fragment);
  const mesh = displayMesh();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  const uniform = (name) => gl.getUniformLocation(program, name);
  const frame = uniform('frame'),
    turn = uniform('turn'),
    power = uniform('power'),
    visibility = uniform('visibility');
  gl.uniform1i(uniform('wallpaper'), 0);
  gl.uniform1i(uniform('finishMap'), 9);
  gl.uniform1i(uniform('desktop'), 10);
  gl.uniform1i(uniform('activity'), 11);
  gl.bindVertexArray(null);

  return (pose, w, h) => {
    gl.useProgram(program);
    gl.bindVertexArray(vao);
    const scale = pose.width / 938;
    gl.uniform4f(frame, (scale * 2) / w, (-scale * 2) / h, (pose.x * 2) / w - 1, 1 - (pose.y * 2) / h);
    gl.uniform1f(turn, pose.turn);
    gl.uniform1f(power, pose.power);
    gl.uniform1f(visibility, pose.visibility);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 4);
    gl.bindVertexArray(null);
  };
}
