import { useText } from "./i18n";
import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { useMotion } from "./Experience";
import { Field } from "./Field";

// A single half twist joins (u + 2π, v) to (u, -v). The edge closes after two laps.
const vertex = `
attribute vec3 seed;
uniform vec2 size;
uniform vec2 angle;
uniform vec3 accent;
uniform float time, light, scale;
varying vec4 ink;
mat2 turn(float a){ return mat2(cos(a),sin(a),-sin(a),cos(a)); }
void main(){
 float u=seed.x+time*.095;
 float v=seed.y;
 float r=seed.z;
 vec3 p;
 float twist=.5*u+.65+.17*time;
 float width=.53*v;
 float radius=1.12+width*cos(twist);
 p=vec3(radius*cos(u),radius*sin(u),width*sin(twist));
 p.yz=turn(.97+angle.y+.09*sin(time*.32))*p.yz;
 p.xz=turn(angle.x+.12*sin(time*.28))*p.xz;
 p.xy=turn(.36)*p.xy;
 float near=clamp(.55+p.z*.32,0.,1.);
 float z=3.9/(4.3-p.z*.57);
 if(r<0.){
   p=vec3(seed.xy,0.);
   p.xy+=vec2(sin(time*.12+seed.x),cos(time*.09+seed.y))*.03+angle*.04;
   z=1.23;
 }
 float rim=smoothstep(.945,1.,abs(v));
 float strand=pow(.5+.5*cos(v*44.),5.);
 float glint=pow(.5+.5*cos(2.*u-time*.9+v*cos(.5*u)*3.),9.);
 float brightness=.13+.48*near+.15*strand+.19*glint+.42*rim;
 vec3 base=mix(accent*.36,accent,near);
 base+=glint*.21+rim*.38;
 ink=vec4(mix(base,accent*.78,light),brightness*(.29+.65*abs(r)));
 if(r<0.) ink.a=pow(abs(r),3.)*.76;
 gl_PointSize=scale*(r<0.? .8+abs(r)*1.1 : (.76+near*.85+glint*.4+rim*.45)*(.74+.52*r));
 gl_Position=vec4(p.xy*z*vec2(size.y/size.x,1.)*.70,0.,1.);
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
  const { power, color } = useMotion();
  const [frozen, pause] = useState(false);
  const paused = frozen || power === 0;
  const [fallback, setFallback] = useState(false);
  const [reset, resetScene] = useState(0);
  const pose = useRef({ time: 0, x: 0, y: 0 });
  useEffect(() => {
    const el = canvas.current!,
      gl = el.getContext("webgl", { alpha: true, antialias: false });
    if (!gl) {
      setFallback(true);
      return;
    }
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
          (2 * j) / 103 - 1,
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
    if (light)
      gl.blendFuncSeparate(
        gl.SRC_ALPHA,
        gl.ONE_MINUS_SRC_ALPHA,
        gl.ONE,
        gl.ONE_MINUS_SRC_ALPHA,
      );
    else gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    const param = (name: string) => gl.getUniformLocation(program, name);
    const angle = param("angle"),
      time = param("time"),
      size = param("size"),
      scale = param("scale");
    gl.uniform1f(param("light"), Number(light));
    gl.uniform3fv(
      param("accent"),
      color
        .slice(1)
        .match(/../g)!
        .map((hex) => parseInt(hex, 16) / 255),
    );
    const p = pose.current;
    let x = p.x,
      y = p.y,
      last = 0,
      frame = 0,
      visible = true;
    function draw(now: number) {
      if (!gl || !visible || document.hidden) return;
      if (!paused) p.time += Math.min(0.05, (now - last) / 1000) * power * 1.4;
      last = now;
      p.x += (x - p.x) * (paused ? 1 : 0.1);
      p.y += (y - p.y) * (paused ? 1 : 0.1);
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
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      refresh();
    });
    observer.observe(el);
    el.onkeydown = (e) => {
      const step = 0.16;
      switch (e.key) {
        case "ArrowLeft":
          x -= step;
          break;
        case "ArrowRight":
          x += step;
          break;
        case "ArrowUp":
          y -= step;
          break;
        case "ArrowDown":
          y += step;
          break;
        default:
          return;
      }
      e.preventDefault();
      refresh();
    };
    el.onpointerdown = (e) => el.setPointerCapture(e.pointerId);
    el.onpointermove = (e) => {
      if (e.buttons) {
        x += e.movementX * 0.009;
        y += e.movementY * 0.009;
      } else if (!paused) {
        x = (e.offsetX / el.clientWidth - 0.5) * power * 0.8;
        y = (e.offsetY / el.clientHeight - 0.5) * power * 0.8;
      }
      refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    return () => {
      resize.disconnect();
      observer.disconnect();
      el.onkeydown = null;
      document.removeEventListener("visibilitychange", refresh);
      cancelAnimationFrame(frame);
      el.onpointermove = null;
      el.onpointerdown = null;
      gl.deleteBuffer(buf);
      gl.deleteProgram(program);
    };
  }, [paused, light, reset, power, color]);
  return (
    <>
      <Field paused={paused} />
      <div className={"orbit" + (fallback ? " no-webgl" : "")}>
        <div className="reticle" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <canvas
          ref={canvas}
          tabIndex={fallback ? -1 : 0}
          aria-label={t("Möbius strip. Drag or use arrow keys to rotate.")}
        />
        {!fallback && (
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
              disabled={!power}
              aria-label={paused ? t("Play motion") : t("Pause motion")}
              onClick={() => pause(!paused)}
            >
              {paused ? <Play /> : <Pause />}
            </button>
          </div>
        )}
      </div>
    </>
  );
}
