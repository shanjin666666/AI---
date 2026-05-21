import { SynthParams, OscillatorType } from '../types';

export class SynthEngine {
  private audioCtx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private delayNode: DelayNode | null = null;
  private delayFeedback: GainNode | null = null;

  // Sequencer state
  private isPlaying = false;
  private currentStep = 0;
  private nextNoteTime = 0.0;
  private timerId: number | null = null;
  private lookahead = 25.0; // ms
  private scheduleAheadTime = 0.1; // seconds
  private tempo = 120; // BPM

  // Params state
  private params: SynthParams = {
    reverb: 40,
    tempo: 100,
    oscillator: 'triangle',
    resonance: 30,
    bassGlow: 50,
    filterCutoff: 1000
  };

  // Node hooks for external HTML5 audio elements
  private audioSource: MediaElementAudioSourceNode | null = null;
  private connectedElements = new WeakSet<HTMLAudioElement>();

  // Chord Progression (Am, F, C, G)
  private chordProgression = [
    [57, 60, 64], // Am (A3, C4, E4)
    [53, 57, 60], // F (F3, A3, C4)
    [48, 52, 55], // C (C3, E3, G3)
    [55, 59, 62]  // G (G3, B3, D4)
  ];

  constructor() {
    this.tempo = this.params.tempo;
  }

  public setVolume(vol: number) {
    if (this.masterGain && this.audioCtx) {
      // Scale slightly for speaker protection
      this.masterGain.gain.setValueAtTime(vol * 0.4, this.audioCtx.currentTime);
    }
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getAudioContext(): AudioContext | null {
    return this.audioCtx;
  }

  public init() {
    if (this.audioCtx) return;

    // Create context, supporting browser prefixes
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    this.audioCtx = new AudioContextClass();
    
    // Master Gain
    this.masterGain = this.audioCtx.createGain();
    this.masterGain.gain.setValueAtTime(0.4, this.audioCtx.currentTime);

    // Filter
    this.filter = this.audioCtx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.setValueAtTime(this.params.filterCutoff, this.audioCtx.currentTime);
    this.filter.Q.setValueAtTime(this.params.resonance / 10, this.audioCtx.currentTime);

    // Analyser
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 256;

    // Delay Node for Space Reverb Effects
    this.delayNode = this.audioCtx.createDelay(1.0);
    this.delayFeedback = this.audioCtx.createGain();
    
    this.delayNode.delayTime.setValueAtTime(0.375, this.audioCtx.currentTime); // 3/16 delay at 120bpm approx
    this.delayFeedback.gain.setValueAtTime(this.params.reverb / 200, this.audioCtx.currentTime); // feedback proportional to reverb param

    // Connections
    // MasterGain -> Filter -> Analyser -> Destination
    // Plucks also send to Delay
    this.masterGain.connect(this.filter);
    
    // Connect Delay
    this.filter.connect(this.delayNode);
    this.delayNode.connect(this.delayFeedback);
    this.delayFeedback.connect(this.delayNode); // feedback loop
    this.delayFeedback.connect(this.filter); // inject delay back into filter

    this.filter.connect(this.analyser);
    this.analyser.connect(this.audioCtx.destination);
  }

  // Route an existing HTML5 audio element through our analyser
  public connectAudioElement(audioElement: HTMLAudioElement) {
    this.init();
    if (!this.audioCtx || !this.analyser) return;

    if (this.connectedElements.has(audioElement)) {
      // Already connected to this element — just ensure routing
      if (this.audioSource) {
        try {
          this.audioSource.connect(this.analyser);
        } catch (e) {
          // ignore already connected error
        }
      }
      return;
    }

    // If we already have a MediaElementSource, the audio element is bound at the
    // browser level. React StrictMode may cause double-mount which tries to call
    // createMediaElementSource again on the same DOM element — that throws.
    // In that case, just re-route the existing source.
    if (this.audioSource) {
      try {
        this.audioSource.connect(this.analyser);
        this.connectedElements.add(audioElement);
        return;
      } catch (e) {
        // Source might be disconnected, try creating a new one below
      }
    }

    try {
      this.audioSource = this.audioCtx.createMediaElementSource(audioElement);
      this.audioSource.connect(this.analyser);
      this.connectedElements.add(audioElement);
    } catch (e) {
      // If createMediaElementSource fails (e.g. StrictMode double-mount),
      // the source node from the first mount still exists and is still
      // attached to the element. Just reconnect it.
      if (this.audioSource) {
        try {
          this.audioSource.connect(this.analyser);
          this.connectedElements.add(audioElement);
        } catch (e2) {}
      }
    }
  }

  // Playback control
  public start(startTimeOffset = 0) {
    this.init();
    if (this.isPlaying) return;

    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume();
    }

    this.isPlaying = true;
    this.currentStep = Math.floor((startTimeOffset * (this.tempo / 60) * 4)) % 16;
    this.nextNoteTime = this.audioCtx!.currentTime;
    
    this.schedulerLoop();
  }

  public stop() {
    this.isPlaying = false;
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
  }

  public updateParams(newParams: Partial<SynthParams>) {
    this.params = { ...this.params, ...newParams };
    
    if (newParams.tempo) {
      this.tempo = newParams.tempo;
    }

    if (this.audioCtx) {
      const time = this.audioCtx.currentTime;

      if (newParams.filterCutoff && this.filter) {
        this.filter.frequency.setTargetAtTime(newParams.filterCutoff, time, 0.1);
      }

      if (newParams.resonance && this.filter) {
        this.filter.Q.setTargetAtTime(newParams.resonance / 10, time, 0.1);
      }

      if (newParams.reverb !== undefined && this.delayFeedback) {
        const feedbackValue = Math.min(0.7, (newParams.reverb / 150));
        this.delayFeedback.gain.setTargetAtTime(feedbackValue, time, 0.1);
      }
    }
  }

  // Scheduling engine
  private schedulerLoop = () => {
    if (!this.isPlaying || !this.audioCtx) return;

    while (this.nextNoteTime < this.audioCtx.currentTime + this.scheduleAheadTime) {
      this.scheduleNote(this.currentStep, this.nextNoteTime);
      this.advanceStep();
    }

    this.timerId = window.setTimeout(this.schedulerLoop, this.lookahead);
  };

  private advanceStep() {
    // 16-step sequencer (each is a 16th note)
    const secondsPerBeat = 60.0 / this.tempo;
    const secondsPerStep = 0.25 * secondsPerBeat; // 1/4 of a beat
    
    this.nextNoteTime += secondsPerStep;
    this.currentStep = (this.currentStep + 1) % 16;
  }

  // Synth sounds synthesis
  private scheduleNote(step: number, time: number) {
    if (!this.audioCtx || !this.masterGain) return;

    // Chord progression index (changes every 4 beats / 16 steps)
    // Let's cycle them over 16 steps (each chord lasts 4 beats, meaning 16 sixteenths)
    // To make it interesting, chord changes every 16 steps.
    const chordIndex = Math.floor(step / 4) % 4; 
    const currentChordNotes = this.chordProgression[chordIndex];

    // 1. Play deep ambient drone pad on step 0, 4, 8, 12
    if (step % 4 === 0) {
      this.playPad(currentChordNotes, time, 1.2);
    }

    // 2. Play cyber bass notes following the chord roots
    if (step % 2 === 0) {
      const bassNote = currentChordNotes[0] - 12; // An octave lower
      // Rhythm check
      const playsOnStep = [0, 2, 4, 6, 8, 10, 12, 14].includes(step % 16);
      if (playsOnStep) {
        this.playBass(bassNote, time, 0.22);
      }
    }

    // 3. Play sci-fi plucks/arpeggios (Generates a futuristic melody)
    // Arpeggiator pattern: select a note from the current chord or scale
    const scaleNotes = [57, 59, 60, 62, 64, 67, 69, 72]; // A minor pentatonic or natural minor
    let melodyNoteValue = scaleNotes[Math.floor(Math.sin(step * 0.9 + 2) * 4 + 4)];
    
    // Schedule pluck on rhythmic steps
    const isPluckStep = [0, 3, 6, 8, 11, 14].includes(step);
    if (isPluckStep) {
      this.playPluck(melodyNoteValue, time, 0.15);
    }

    // 4. Synthesized High Tech Drums
    // Kick drum: on step 0, 4, 8, 12
    if (step % 4 === 0) {
      this.playKick(time);
    }

    // Hi-hat drum: on step 2, 6, 10, 14 (offbeat) and some sixteenths
    if (step % 2 === 2 || step % 4 === 1 || step % 4 === 3) {
      this.playHihat(time, step % 4 === 2 ? 0.05 : 0.02);
    }
  }

  // Ambient Pad Synthesizer
  private playPad(midiNotes: number[], time: number, duration: number) {
    if (!this.audioCtx) return;

    midiNotes.forEach((midi, idx) => {
      const osc = this.audioCtx!.createOscillator();
      const gainNode = this.audioCtx!.createGain();

      osc.type = 'sine'; // Smooth pads
      osc.frequency.setValueAtTime(this.midiToFreq(midi - 12), time); // 1 active octave down for depth

      // Pad Envelope
      gainNode.gain.setValueAtTime(0, time);
      gainNode.gain.linearRampToValueAtTime(0.06, time + 0.3); // Slow attack
      gainNode.gain.setValueAtTime(0.06, time + duration - 0.4);
      gainNode.gain.exponentialRampToValueAtTime(0.001, time + duration); // Smooth release

      // Slight detune for cyber space effect
      osc.detune.setValueAtTime((idx - 1) * 15, time);

      osc.connect(gainNode);
      if (this.masterGain) gainNode.connect(this.masterGain);

      osc.start(time);
      osc.stop(time + duration);
    });
  }

  // Deep tech bass
  private playBass(midiNote: number, time: number, duration: number) {
    if (!this.audioCtx || !this.masterGain) return;

    // Sub oscillator + grit oscillator
    const osc1 = this.audioCtx.createOscillator();
    const osc2 = this.audioCtx.createOscillator();
    const bassGain = this.audioCtx.createGain();

    osc1.type = 'triangle'; // Rich sub-bass
    osc2.type = 'sawtooth'; // Grid grit

    const freq = this.midiToFreq(midiNote - 12); // Extra deep
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    
    // grit volume proportional to "bassGlow" parameter
    const gritVolume = (this.params.bassGlow / 100) * 0.04;
    
    osc1.connect(bassGain);
    osc2.connect(bassGain);
    bassGain.connect(this.masterGain);

    // Bass gain envelope
    bassGain.gain.setValueAtTime(0, time);
    bassGain.gain.linearRampToValueAtTime(0.08 + gritVolume, time + 0.02); // punchy attack
    bassGain.gain.exponentialRampToValueAtTime(0.001, time + duration); // smooth decay

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration);
    osc2.stop(time + duration);
  }

  // Cyber Bell / Pluck Lead
  private playPluck(midiNote: number, time: number, duration: number) {
    if (!this.audioCtx || !this.masterGain) return;

    const osc = this.audioCtx.createOscillator();
    const pluckGain = this.audioCtx.createGain();

    // Use selected oscillator type from parameters!
    osc.type = this.params.oscillator;
    
    const freq = this.midiToFreq(midiNote + 12); // Shimmering high pitches
    osc.frequency.setValueAtTime(freq, time);

    // Frequency modulation / slide for cyber sound
    osc.frequency.exponentialRampToValueAtTime(freq * 0.5, time + 0.15);

    osc.connect(pluckGain);
    pluckGain.connect(this.masterGain);

    // Pluck Envelope
    pluckGain.gain.setValueAtTime(0, time);
    pluckGain.gain.linearRampToValueAtTime(0.12, time + 0.005); // Super attack
    pluckGain.gain.exponentialRampToValueAtTime(0.001, time + duration); // Fast decay

    osc.start(time);
    osc.stop(time + duration);
  }

  // Synthesized Cyber Kick
  private playKick(time: number) {
    if (!this.audioCtx || !this.masterGain) return;

    const osc = this.audioCtx.createOscillator();
    const kickGain = this.audioCtx.createGain();

    osc.type = 'sine';
    
    // Pitch envelope: drops rapidly from 150Hz to 45Hz
    osc.frequency.setValueAtTime(150, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.12);

    osc.connect(kickGain);
    kickGain.connect(this.masterGain);

    // Volume envelope
    kickGain.gain.setValueAtTime(0.35, time);
    kickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.25);

    osc.start(time);
    osc.stop(time + 0.26);
  }

  // Synthesized Hi-Hat (Noise based)
  private playHihat(time: number, volume: number) {
    if (!this.audioCtx || !this.masterGain) return;

    // Synthesize white noise buffer
    const bufferSize = this.audioCtx.sampleRate * 0.05; // 50ms hi-hat
    const buffer = this.audioCtx.createBuffer(1, bufferSize, this.audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSource = this.audioCtx.createBufferSource();
    noiseSource.buffer = buffer;

    // Filter hi-hat noise
    const hatFilter = this.audioCtx.createBiquadFilter();
    hatFilter.type = 'highpass';
    hatFilter.frequency.setValueAtTime(7000, time); // crisp high frequencies

    const hatGain = this.audioCtx.createGain();
    
    noiseSource.connect(hatFilter);
    hatFilter.connect(hatGain);
    hatGain.connect(this.masterGain);

    // Envelope
    hatGain.gain.setValueAtTime(volume, time);
    hatGain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    noiseSource.start(time);
    noiseSource.stop(time + 0.05);
  }

  private midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
}
