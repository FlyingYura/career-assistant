import { useText } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";

// Each point stays on a strand of a twisting toroidal surface.
const vertex = `
attribute vec3 seed;
uniform vec2 size;
uniform vec2 angle;
uniform float time, light, scale;
varying vec4 ink;
mat2 turn(float a){ return mat2(cos(a),sin(a),-sin(a),cos(a)); }
void main(){
 float u=seed.x+time*.095;
 float v=seed.y;
 float r=seed.z;
 vec3 p;
 float a=u*1.5+.5*sin(u*3.+time*.35)+time*.22;
 vec2 section=turn(a)*vec2(.61*cos(v),.205*sin(v));
 float radius=1.03+section.x+.12*cos(3.*u+time*.4);
 p=vec3(radius*cos(u), radius*sin(u),section.y+.39*sin(3.*u+time*.4));
 p.xy=turn(time*.055)*p.xy;
 p.yz=turn(.88+angle.y+.12*sin(time*.27))*p.yz;
 p.xz=turn(angle.x+.15*sin(time*.32))*p.xz;
 p.xy=turn(.36)*p.xy;
 float near=clamp(.55+p.z*.32,0.,1.);
 float z=3.9/(4.3-p.z*.57);
 if(r<0.){
   p=vec3(seed.xy,0.);
   p.xy+=vec2(sin(time*.12+seed.x),cos(time*.09+seed.y))*.03+angle*.04;
   z=1.23;
 }
 float brightness=.23+.77*near;
 vec3 base=mix(vec3(.02,.46,.53),vec3(.53,1.,.94),near*near);
 float glint=smoothstep(.94,1.,sin(v*9.+u*4.-time*.8));
 base+=glint*.21;
 ink=vec4(mix(base,vec3(.008,.29,.32),light),brightness*(.25+.65*abs(r)));
 if(r<0.) ink.a=pow(abs(r),3.)*.76;
 gl_PointSize=scale*(r<0.? .8+abs(r)*1.1 : (.78+near*.95+glint*.45)*(.74+.52*r));
 gl_Position=vec4(p.xy*z*vec2(size.y/size.x,1.)*.665,0.,1.);
}`;
const fragment = `
precision mediump float;
varying vec4 ink;
void main(){
 float d=length(gl_PointCoord-.5);
 gl_FragColor=vec4(ink.rgb,ink.a*(1.-smoothstep(.17,.5,d)));
}`;

export default function Orbit({ light }: { light: boolean }) {
  const t = useText();

  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, pause] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [reset, resetScene] = useState(0);
  const pose = useRef({ time: 0, x: 0, y: 0 });
  useEffect(() => {
    const el = canvas.current!,
      gl = el.getContext("webgl", { alpha: true, antialias: false });
    if (!gl) return;
    const program = gl.createProgram()!;
    function shader(type: number, source: string) {
      const sh = gl!.createShader(type)!;
      gl!.shaderSource(sh, source);
      gl!.compileShader(sh);
      if (!gl!.getShaderParameter(sh, gl!.COMPILE_STATUS))
        throw Error(gl!.getShaderInfoLog(sh)!);
      gl!.attachShader(program, sh);
      gl!.deleteShader(sh);
    }
    shader(gl.VERTEX_SHADER, vertex);
    shader(gl.FRAGMENT_SHADER, fragment);
    gl.linkProgram(program);
    gl.useProgram(program);
    const points: number[] = [];
    let key = 123;
    const rand = () => (key = (key * 16807) % 2147483647) / 2147483647;
    for (let j = 0; j < 104; j++)
      for (let i = 0; i < 640; i++)
        points.push(
          ((i + rand() * 0.25) * Math.PI) / 320,
          (j * Math.PI) / 52,
          rand(),
        );
    for (let i = 0; i < 3200; i++)
      points.push(rand() * 6 - 3, rand() * 2.6 - 1.3, -rand());
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    const seed = gl.getAttribLocation(program, "seed");
    gl.enableVertexAttribArray(seed);
    gl.vertexAttribPointer(seed, 3, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, light ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE);
    const param = (name: string) => gl.getUniformLocation(program, name);
    const angle = param("angle"),
      time = param("time"),
      size = param("size"),
      scale = param("scale");
    gl.uniform1f(param("light"), Number(light));
    const p = pose.current;
    let x = p.x,
      y = p.y,
      last = 0,
      frame = 0;
    function draw(now: number) {
      if (!gl) return;
      if (!paused) p.time += Math.min(0.05, (now - last) / 1000);
      last = now;
      p.x += (x - p.x) * 0.1;
      p.y += (y - p.y) * 0.1;
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(angle, p.x, p.y);
      gl.uniform1f(time, p.time);
      gl.drawArrays(gl.POINTS, 0, points.length / 3);
      if (
        (!paused && !document.hidden) ||
        Math.abs(p.x - x) + Math.abs(p.y - y) > 0.001
      )
        frame = requestAnimationFrame(draw);
    }
    function refresh() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(draw);
    }
    const resize = new ResizeObserver(() => {
      const d = Math.min(devicePixelRatio, 2);
      el.width = el.clientWidth * d;
      el.height = el.clientHeight * d;
      gl.viewport(0, 0, el.width, el.height);
      gl.uniform2f(size, el.width, el.height);
      gl.uniform1f(scale, d);
      refresh();
    });
    resize.observe(el);
    el.onpointerdown = (e) => el.setPointerCapture(e.pointerId);
    el.onpointermove = (e) => {
      if (e.buttons) {
        x += e.movementX * 0.009;
        y += e.movementY * 0.009;
      } else if (!paused) {
        x = (e.offsetX / el.clientWidth - 0.5) * 0.55;
        y = (e.offsetY / el.clientHeight - 0.5) * 0.55;
      }
      refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      resize.disconnect();
      document.removeEventListener("visibilitychange", refresh);
      cancelAnimationFrame(frame);
      el.onpointermove = null;
      el.onpointerdown = null;
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
    };
  }, [paused, light, reset]);
  return (
    <div className="orbit">
      <canvas
        ref={canvas}
        aria-label="Interactive particle sculpture, drag to rotate"
      />
      <div className="scene-control">
        <span>{t("DRAG TO ROTATE")}</span>
        <button
          aria-label={t("Reset rotation")}
          onClick={() => {
            pose.current = { time: 0, x: 0, y: 0 };
            resetScene(reset + 1);
          }}
        >
          <RotateCcw />
        </button>
        <button
          aria-label={paused ? t("Play motion") : t("Pause motion")}
          onClick={() => pause(!paused)}
        >
          {paused ? <Play /> : <Pause />}
        </button>
      </div>
    </div>
  );
}
