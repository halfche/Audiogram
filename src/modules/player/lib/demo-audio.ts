interface DemoPreset {
  filename: string;
  bpm: number;
  bars: number;
  rootMidi: number;
  scaleIntervals: readonly number[];
  progression: readonly (readonly number[])[];
  kickPattern: readonly number[];
  snarePattern: readonly number[];
  hatPattern: readonly number[];
  arpPattern: readonly number[];
}

const DEMO_PRESETS: readonly DemoPreset[] = [
  {
    filename: "Midnight Orbit.wav",
    bpm: 96,
    bars: 8,
    rootMidi: 45,
    scaleIntervals: [0, 3, 5, 7, 10, 12, 15, 19],
    progression: [
      [0, 3, 7, 10],
      [5, 8, 12, 15],
      [3, 7, 10, 14],
      [7, 10, 14, 17],
    ],
    kickPattern: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    snarePattern: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
    hatPattern: [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 1, 0],
    arpPattern: [0, 2, 4, 3, 5, 2, 4, 6, 0, 3, 5, 4, 7, 5, 4, 2],
  },
  {
    filename: "Solar Drift.wav",
    bpm: 108,
    bars: 8,
    rootMidi: 48,
    scaleIntervals: [0, 2, 4, 7, 9, 12, 14, 16],
    progression: [
      [0, 4, 7, 11],
      [9, 12, 16, 19],
      [5, 9, 12, 16],
      [7, 11, 14, 17],
    ],
    kickPattern: [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snarePattern: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
    hatPattern: [1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 1],
    arpPattern: [0, 2, 4, 6, 4, 2, 5, 3, 1, 3, 5, 7, 5, 3, 2, 0],
  },
  {
    filename: "Emerald Echo.wav",
    bpm: 118,
    bars: 8,
    rootMidi: 41,
    scaleIntervals: [0, 2, 3, 7, 9, 12, 14, 15],
    progression: [
      [0, 3, 7, 10],
      [3, 7, 10, 14],
      [7, 10, 14, 17],
      [5, 8, 12, 15],
    ],
    kickPattern: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
    snarePattern: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
    hatPattern: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0],
    arpPattern: [0, 3, 5, 3, 7, 5, 3, 2, 0, 4, 6, 4, 7, 5, 3, 1],
  },
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function encodeWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const blockAlign = numChannels * 2;
  const byteRate = sampleRate * blockAlign;
  const dataSize = length * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const ch0 = buffer.getChannelData(0);
  const ch1 = numChannels > 1 ? buffer.getChannelData(1) : ch0;

  let offset = 44;
  for (let i = 0; i < length; i++) {
    const s0 = Math.max(-1, Math.min(1, ch0[i]));
    const s1 = Math.max(-1, Math.min(1, ch1[i]));
    view.setInt16(offset, s0 < 0 ? s0 * 0x8000 : s0 * 0x7fff, true);
    view.setInt16(offset + 2, s1 < 0 ? s1 * 0x8000 : s1 * 0x7fff, true);
    offset += 4;
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

async function synthesizePresetFile(preset: DemoPreset): Promise<File> {
  const stepDur = 60 / preset.bpm / 4;
  const totalSteps = preset.bars * 16;
  const duration = totalSteps * stepDur;
  const sampleRate = 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);

  const master = ctx.createGain();
  master.gain.value = 0.82;
  master.connect(ctx.destination);

  const noiseBuffer = ctx.createBuffer(1, sampleRate * 0.4, sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  let seed = 1337;
  for (let i = 0; i < noiseData.length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    noiseData[i] = (seed / 0xffffffff) * 2 - 1;
  }

  for (let bar = 0; bar < preset.bars; bar++) {
    const chord = preset.progression[bar % preset.progression.length];
    const barStart = bar * 16 * stepDur;
    const barDur = 16 * stepDur;

    chord.forEach((semi, idx) => {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = idx % 2 === 0 ? "sawtooth" : "triangle";
      osc.frequency.value = midiToFreq(preset.rootMidi + 12 + semi);
      osc.detune.value = (idx - 1.5) * 6;

      filter.type = "lowpass";
      filter.frequency.value = 1250;

      gain.gain.setValueAtTime(0.0001, barStart);
      gain.gain.linearRampToValueAtTime(0.06, barStart + 0.14);
      gain.gain.setValueAtTime(0.055, barStart + barDur - 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, barStart + barDur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(barStart);
      osc.stop(barStart + barDur + 0.02);
    });
  }

  for (let step = 0; step < totalSteps; step++) {
    const t = step * stepDur;
    const localStep = step % 16;
    const bar = Math.floor(step / 16);
    const chord = preset.progression[bar % preset.progression.length];

    if (preset.kickPattern[localStep]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(140, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
      gain.gain.setValueAtTime(0.65, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + 0.28);
    }

    if (preset.snarePattern[localStep]) {
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1800;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      noise.connect(bp);
      bp.connect(gain);
      gain.connect(master);
      noise.start(t);
      noise.stop(t + 0.16);
    }

    if (preset.hatPattern[localStep]) {
      const hat = ctx.createBufferSource();
      hat.buffer = noiseBuffer;
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 7200;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.08, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
      hat.connect(hp);
      hp.connect(gain);
      gain.connect(master);
      hat.start(t);
      hat.stop(t + 0.055);
    }

    if (localStep % 4 === 0 || localStep === 10) {
      const bass = ctx.createOscillator();
      const bf = ctx.createBiquadFilter();
      const bg = ctx.createGain();
      bass.type = "sawtooth";
      bass.frequency.value = midiToFreq(preset.rootMidi + chord[0] - 12);
      bf.type = "lowpass";
      bf.frequency.setValueAtTime(280, t);
      bf.frequency.exponentialRampToValueAtTime(110, t + stepDur * 2.5);
      bg.gain.setValueAtTime(0.28, t);
      bg.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 2.7);
      bass.connect(bf);
      bf.connect(bg);
      bg.connect(master);
      bass.start(t);
      bass.stop(t + stepDur * 2.8);
    }

    if (step % 2 === 0) {
      const scaleIdx = preset.arpPattern[localStep] % preset.scaleIntervals.length;
      const arp = ctx.createOscillator();
      const af = ctx.createBiquadFilter();
      const ag = ctx.createGain();
      arp.type = "triangle";
      arp.frequency.value = midiToFreq(preset.rootMidi + 24 + preset.scaleIntervals[scaleIdx]);
      af.type = "lowpass";
      af.frequency.setValueAtTime(2400, t);
      af.frequency.exponentialRampToValueAtTime(750, t + stepDur * 1.8);
      ag.gain.setValueAtTime(0.0001, t);
      ag.gain.linearRampToValueAtTime(0.13, t + 0.012);
      ag.gain.exponentialRampToValueAtTime(0.0001, t + stepDur * 1.85);
      arp.connect(af);
      af.connect(ag);
      ag.connect(master);
      arp.start(t);
      arp.stop(t + stepDur * 1.9);
    }
  }

  const rendered = await ctx.startRendering();
  const blob = encodeWav(rendered);
  return new File([blob], preset.filename, { type: "audio/wav" });
}

export async function createDemoTrackFiles(): Promise<File[]> {
  return Promise.all(DEMO_PRESETS.map(synthesizePresetFile));
}
