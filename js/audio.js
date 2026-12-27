// Sonido generado en vivo, sin archivos.
let ac, master, wind, windF, rum, rumG, pad, muted = false;
const SC = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24];
export function start() {
  if (ac) { ac.resume(); return; }
  try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
  master = ac.createGain(); master.gain.value = muted ? 0 : .7; const cp = ac.createDynamicsCompressor(); master.connect(cp).connect(ac.destination);
  const nb = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; start.nb = nb;
  const n = ac.createBufferSource(); n.buffer = nb; n.loop = true; windF = ac.createBiquadFilter(); windF.type = 'bandpass'; windF.frequency.value = 420; windF.Q.value = .8; wind = ac.createGain(); wind.gain.value = .1; n.connect(windF).connect(wind).connect(master); n.start();
  const n2 = ac.createBufferSource(); n2.buffer = nb; n2.loop = true; n2.playbackRate.value = .3; rum = ac.createBiquadFilter(); rum.type = 'lowpass'; rum.frequency.value = 110; rumG = ac.createGain(); rumG.gain.value = 0; n2.connect(rum).connect(rumG).connect(master); n2.start();
  pad = ac.createGain(); pad.gain.value = .05; const pf = ac.createBiquadFilter(); pf.frequency.value = 520; pad.connect(pf).connect(master);
  for (const [f, t] of [[55, 'sawtooth'], [55.3, 'sawtooth'], [82.4, 'triangle'], [130.8, 'sine'], [164.6, 'sine']]) { const o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain(); o.type = t; o.frequency.value = f; g.gain.value = .5; l.frequency.value = .03 + Math.random() * .08; lg.gain.value = .45; l.connect(lg).connect(g.gain); o.connect(g).connect(pad); o.start(); l.start(); }
}
export function drive(speed, air, storm) { if (!ac) return; const t = ac.currentTime; rumG.gain.setTargetAtTime(air ? .05 : .25 + speed * .012, t, .08); rum.frequency.setTargetAtTime(70 + speed * 2.2, t, .1); wind.gain.setTargetAtTime(.05 + speed * .0016 + storm * .35 + (air ? .1 : 0), t, .15); windF.frequency.setTargetAtTime(330 + speed * 7 + (air ? 400 : 0), t, .2); }
export function quiet() { if (ac) { rumG.gain.setTargetAtTime(0, ac.currentTime, .3); } }
function tone(f, dur, vol, type = 'sine', to) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(master); o.start(); o.stop(t + dur + .05); }
function hiss(dur, vol, f0, f1) { const n = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), t = ac.currentTime; n.buffer = start.nb; f.type = 'bandpass'; f.Q.value = .7; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); n.connect(f).connect(g).connect(master); n.start(t, Math.random()); n.stop(t + dur); }
export const sfx = {
  bite() { if (!ac) return; tone(74, .28, .7, 'sine', 34); hiss(.12, 1, 1900, 500); for (let i = 0; i < 7; i++) setTimeout(() => hiss(.03 + Math.random() * .06, .55 * Math.random() + .2, 900 + Math.random() * 2600, 350), 20 + i * 28 + Math.random() * 25); },
  chew() { if (!ac) return; tone(58, .16, .35, 'sine', 38); for (let i = 0; i < 3; i++) setTimeout(() => hiss(.04, .16 + Math.random() * .2, 700 + Math.random() * 1200, 260), i * 34); },
  jump() { if (!ac) return; hiss(1, .6, 300, 2200); tone(60, .9, .4, 'sawtooth', 140); },
  land() { if (!ac) return; hiss(.9, 1, 900, 90); tone(85, .7, .8, 'sine', 28); },
  cross() { if (ac) hiss(1.1, .5, 260, 900); },
  die() { if (!ac) return; hiss(2.4, 1.1, 1400, 60); tone(150, 2.2, .7, 'sawtooth', 24); tone(98, 2.5, .3, 'sine', 40); }
};
export function mute(m) { muted = m; if (ac) master.gain.setTargetAtTime(m ? 0 : .7, ac.currentTime, .05); }
