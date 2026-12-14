"""
SPREE 30-Second Launch Video — Studio Audio & SFX Synthesizer
Generates a 48 kHz 16-bit Stereo WAV (30.00s exact) featuring:
- 120 BPM minimalist tech-fintech electronic pulse (sidechained sub-bass, filtered analog pluck arp, tight kick & crisp hats)
- Frame-accurate tactile UI sound effects locked to SPREE_VIDEO_CONFIG timestamps
"""

import os
import math
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 48000
DURATION = 30.0
N = int(SR * DURATION)
BPM = 120.0
BEAT = 60.0 / BPM  # 0.50s


def lowpass(x, cutoff, order=3):
    nyq = 0.5 * SR
    b, a = signal.butter(order, min(0.99, cutoff / nyq), btype="low")
    return signal.lfilter(b, a, x)


def highpass(x, cutoff, order=2):
    nyq = 0.5 * SR
    b, a = signal.butter(order, min(0.99, cutoff / nyq), btype="high")
    return signal.lfilter(b, a, x)


def bandpass(x, lo, hi, order=2):
    nyq = 0.5 * SR
    b, a = signal.butter(order, [max(0.001, lo / nyq), min(0.99, hi / nyq)], btype="band")
    return signal.lfilter(b, a, x)


def add_stereo(buf_l, buf_r, start_sec, mono_sig, gain=1.0, pan=0.0):
    """Mix a mono signal into stereo buffers with constant-power pan (-1=L, +1=R)."""
    i0 = int(round(start_sec * SR))
    if i0 >= N:
        return
    if i0 < 0:
        mono_sig = mono_sig[-i0:]
        i0 = 0
    end = min(N, i0 + len(mono_sig))
    seg = mono_sig[: end - i0] * gain
    angle = (pan + 1.0) * (math.pi / 4.0)
    buf_l[i0:end] += seg * math.cos(angle)
    buf_r[i0:end] += seg * math.sin(angle)


def synth_kick(dur=0.22):
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    # Tight punchy kick: 148 Hz -> 46 Hz
    freq = 46.0 + 102.0 * np.exp(-t * 36.0)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t * 14.5)
    # Crisp click transient
    click = np.sin(2 * np.pi * 1800.0 * t) * np.exp(-t * 240.0) * 0.22
    sig = np.tanh((body + click) * 1.35)
    sig *= np.minimum(1.0, t / 0.002)
    return sig


def synth_hat(dur=0.045, bright=1.0):
    rng = np.random.default_rng(42 + int(bright * 100))
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n)
    hp = highpass(noise, 7200.0 * bright, order=3)
    env = np.exp(-t * (68.0 / max(0.5, bright))) * np.minimum(1.0, t / 0.0015)
    return hp * env


def synth_clap_snap(dur=0.09):
    rng = np.random.default_rng(99)
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n)
    bp = bandpass(noise, 1400.0, 5200.0, order=2)
    env = np.exp(-t * 48.0) * np.minimum(1.0, t / 0.001)
    # Slight tonal wood-click core
    core = np.sin(2 * np.pi * 920.0 * t) * np.exp(-t * 120.0) * 0.35
    return bp * env * 0.8 + core


def synth_pluck(freq, dur=0.32, cutoff=2400.0):
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    # Warm detuned saw + triangle blend
    osc1 = 2.0 * ((t * freq) % 1.0) - 1.0
    osc2 = 2.0 * ((t * freq * 1.004) % 1.0) - 1.0
    tri = 2.0 * np.abs(2.0 * ((t * freq) % 1.0) - 1.0) - 1.0
    raw = 0.35 * osc1 + 0.35 * osc2 + 0.45 * tri
    filt = lowpass(raw, cutoff, order=3)
    env = np.exp(-t * 8.5) * np.minimum(1.0, t / 0.004)
    return filt * env


def synth_pad_chord(freqs, dur=2.2, cutoff=1300.0):
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    acc = np.zeros(n)
    for f in freqs:
        acc += np.sin(2 * np.pi * f * t) * 0.6
        acc += np.sin(2 * np.pi * f * 1.003 * t) * 0.3
        acc += (2.0 * ((t * f) % 1.0) - 1.0) * 0.14
    acc /= max(1.0, len(freqs))
    acc = lowpass(acc, cutoff, order=2)
    atk = np.minimum(1.0, t / 0.18)
    rel = np.minimum(1.0, (dur - t) / 0.35)
    return acc * atk * rel


def synth_whoosh(dur=0.42, rise=True, bright=1.0):
    rng = np.random.default_rng(77 if rise else 88)
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n)
    # Filtered airy whoosh (multi-band sweep approximation via blended bands)
    lo = bandpass(noise, 260, 950, order=2)
    mid = bandpass(noise, 950, 2800 * bright, order=2)
    hi = bandpass(noise, 2400, 6200 * bright, order=2)
    u = t / dur
    if rise:
        w = (1 - u) * lo + (np.sin(np.pi * u)) * mid + (u ** 1.6) * hi * 0.7
        env = (u ** 1.8) * np.minimum(1.0, (1.0 - u) / 0.12)
    else:
        w = (u ** 1.2) * lo + (np.sin(np.pi * u)) * mid + ((1 - u) ** 1.5) * hi * 0.7
        env = np.minimum(1.0, u / 0.08) * ((1.0 - u) ** 1.6)
    return w * env


def synth_ui_click(pitch=1450.0, dur=0.032):
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    f = pitch * np.exp(-t * 35.0)
    phase = 2 * np.pi * np.cumsum(f) / SR
    sig = np.sin(phase) * np.exp(-t * 145.0) + np.sin(2 * np.pi * pitch * 2.1 * t) * np.exp(-t * 220.0) * 0.35
    return sig * np.minimum(1.0, t / 0.001)


def synth_chime(notes, spacing=0.075, dur=0.75):
    total_n = int(SR * (dur + spacing * len(notes)))
    out = np.zeros(total_n)
    for idx, freq in enumerate(notes):
        i0 = int(idx * spacing * SR)
        n = int(SR * dur)
        t = np.linspace(0, dur, n, endpoint=False)
        tone = (
            np.sin(2 * np.pi * freq * t) * 0.7
            + np.sin(2 * np.pi * freq * 2.0 * t) * 0.22 * np.exp(-t * 6.0)
            + np.sin(2 * np.pi * freq * 3.0 * t) * 0.08 * np.exp(-t * 12.0)
        )
        env = np.minimum(1.0, t / 0.004) * np.exp(-t * 4.8)
        end = min(total_n, i0 + n)
        out[i0:end] += tone[: end - i0] * env[: end - i0]
    return out


def synth_sub_impact(dur=0.65):
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    freq = 44.0 + 70.0 * np.exp(-t * 18.0)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    sub = np.sin(phase) * np.exp(-t * 4.2) * np.minimum(1.0, t / 0.003)
    top = synth_ui_click(1200.0, 0.04)
    sub[: len(top)] += top * 0.45
    return np.tanh(sub * 1.2)


def add_stereo_delay(buf_l, buf_r, delay_l=0.1875, delay_r=0.375, feedback=0.22, wet=0.24):
    dl = int(delay_l * SR)
    dr = int(delay_r * SR)
    out_l = buf_l.copy()
    out_r = buf_r.copy()
    # 2 clean taps for crisp modern polish
    for tap in range(1, 3):
        g = wet * (feedback ** (tap - 1))
        sl = dl * tap
        sr = dr * tap
        if sl < N:
            out_l[sl:] += buf_r[: N - sl] * g
        if sr < N:
            out_r[sr:] += buf_l[: N - sr] * g
    return out_l, out_r


def build_audio():
    mus_l = np.zeros(N, dtype=np.float64)
    mus_r = np.zeros(N, dtype=np.float64)
    sfx_l = np.zeros(N, dtype=np.float64)
    sfx_r = np.zeros(N, dtype=np.float64)

    # Musical key: F# minor / A major (clean modern fintech brightness)
    # 4-bar chord cycle (2.0s per chord = 4 beats each):
    # F#m9 -> Dmaj7 -> Amaj7 -> E6
    chords = [
        ([185.00, 220.00, 277.18, 329.63], 92.50),  # F#m7
        ([146.83, 220.00, 277.18, 369.99], 73.42),  # Dmaj7
        ([220.00, 277.18, 329.63, 415.30], 110.00), # Amaj7
        ([164.81, 246.94, 329.63, 415.30], 82.41),  # E
    ]
    arp_notes = [
        [369.99, 440.00, 554.37, 659.25],  # F#4 A4 C#5 E5
        [293.66, 369.99, 440.00, 554.37],  # D4 F#4 A4 C#5
        [329.63, 440.00, 554.37, 659.25],  # E4 A4 C#5 E5
        [329.63, 415.30, 493.88, 659.25],  # E4 G#4 B4 E5
    ]

    kick = synth_kick()
    hat_c = synth_hat(0.036, 1.0)
    hat_o = synth_hat(0.085, 0.8)
    snap = synth_clap_snap()

    # --- 1) Rhythm bed (120 BPM) ---
    # Beats 0..59 (0.0s .. 29.5s)
    for b in range(60):
        t_b = b * BEAT
        # Energy map across the 30s story:
        # 0.0-1.5s: airy intro (no kick yet)
        # 1.5-4.5s: crisp pulse enters
        # 4.5-6.75s: full tight groove
        # 6.75-9.0s: punchy stripped-back kick + macro snap hits
        # 9.0-22.5s: bright clean groove with open hats
        # 22.5-26.0s: peak energy with 16th arp sparkle
        # 26.0-30.0s: clean outro chord resolve (single final hit at 26.0)
        if 1.5 <= t_b < 26.0:
            kick_gain = 0.50 if t_b < 9.0 else 0.54
            if t_b >= 22.5:
                kick_gain = 0.58
            add_stereo(mus_l, mus_r, t_b, kick, gain=kick_gain, pan=0.0)

            # Subtle crisp clap/snap on beats 2 & 4 (except during macro flash 6.75-8.75)
            if b % 2 == 1 and not (6.5 <= t_b <= 8.75):
                add_stereo(mus_l, mus_r, t_b, snap, gain=0.18, pan=0.06)

            # Off-beat hats (half-beat = +0.25s)
            if t_b + 0.25 < 26.0 and not (6.5 <= t_b <= 8.75):
                add_stereo(mus_l, mus_r, t_b + 0.25, hat_c, gain=0.11, pan=-0.18)
                if b % 4 == 3 and t_b >= 9.0:
                    add_stereo(mus_l, mus_r, t_b + 0.375, hat_o, gain=0.08, pan=0.22)

    # --- 2) Warm Harmonic Pads + Sub-Bass ---
    for bar in range(14):  # 0..28s (2.0s per bar)
        t_bar = bar * 2.0
        chord_freqs, bass_f = chords[bar % 4]
        # Pad energy
        if t_bar < 26.0:
            cutoff = 950.0 if t_bar < 9.0 else (1850.0 if t_bar < 22.5 else 2300.0)
            pad_gain = 0.14 if t_bar < 9.0 else 0.17
            pad = synth_pad_chord(chord_freqs, dur=2.15, cutoff=cutoff)
            add_stereo(mus_l, mus_r, t_bar, pad, gain=pad_gain, pan=0.0)
        else:
            # Final lush resolving Amaj7/F#m9 chord at 26.0s
            pad = synth_pad_chord([220.0, 277.18, 329.63, 440.0, 554.37], dur=3.8, cutoff=1700.0)
            add_stereo(mus_l, mus_r, 26.0, pad, gain=0.20, pan=0.0)
            break

        # Pulsing sub-bass (8th-note gentle pump from 1.5s to 26.0s)
        if t_bar >= 2.0 and t_bar < 26.0:
            for sub_i in range(4):
                ts = t_bar + sub_i * 0.5 + 0.12  # off-kick breath
                dur_b = 0.34
                tb = np.linspace(0, dur_b, int(SR * dur_b), endpoint=False)
                b_sig = (
                    np.sin(2 * np.pi * bass_f * tb) * 0.85
                    + np.sin(2 * np.pi * bass_f * 2.0 * tb) * 0.18
                )
                b_env = np.minimum(1.0, tb / 0.025) * np.exp(-tb * 4.5)
                add_stereo(mus_l, mus_r, ts, b_sig * b_env, gain=0.24, pan=0.0)

    # --- 3) Signature Minimalist Pluck Arpeggio (inspired by reference video) ---
    # 8th-note rhythmic pulse (0.25s steps), shifting smoothly with chords
    step_sec = 0.25
    total_steps = int(26.0 / step_sec)
    arp_l = np.zeros(N, dtype=np.float64)
    arp_r = np.zeros(N, dtype=np.float64)
    for s in range(total_steps):
        ts = s * step_sec
        if ts < 0.25:
            continue
        # Mute arp briefly during the punchy macro match-cut flash (6.75 - 8.75) for maximum impact!
        if 6.75 <= ts < 8.75:
            continue
        bar = int(ts // 2.0)
        notes = arp_notes[bar % 4]
        note_f = notes[(s % 4) if (s % 8) < 4 else (3 - (s % 4))]
        # Brighter on the white stage (9.0s+) and ecosystem orbit (22.5s+)
        cutoff = 1600.0 if ts < 9.0 else (2600.0 if ts < 22.5 else 3400.0)
        gain = 0.11 if ts < 1.5 else (0.14 if ts < 9.0 else 0.16)
        pan = -0.25 if s % 2 == 0 else 0.25
        plk = synth_pluck(note_f, dur=0.28, cutoff=cutoff)
        add_stereo(arp_l, arp_r, ts, plk, gain=gain, pan=pan)

    arp_l, arp_r = add_stereo_delay(arp_l, arp_r, delay_l=0.1875, delay_r=0.375, feedback=0.26, wet=0.28)
    mus_l += arp_l
    mus_r += arp_r

    # --- 4) Frame-Synced Tactile UI Sound Effects ---
    # S1: Opening airy swell -> SPREE reveal hit + 3D chip fly-by ticks
    add_stereo(sfx_l, sfx_r, 0.05, synth_whoosh(1.35, rise=True, bright=0.9), gain=0.22, pan=0.0)
    add_stereo(sfx_l, sfx_r, 1.50, synth_sub_impact(0.55), gain=0.48, pan=0.0)
    add_stereo(sfx_l, sfx_r, 1.50, synth_chime([554.37, 880.0], spacing=0.05, dur=0.45), gain=0.18, pan=0.0)
    for idx, (t_tick, pan_t) in enumerate([(1.90, -0.45), (2.25, 0.45), (2.65, -0.35), (3.10, 0.35)]):
        add_stereo(sfx_l, sfx_r, t_tick, synth_ui_click(1350 + idx * 140, 0.03), gain=0.22, pan=pan_t)

    # S2: Transition whoosh into 3D wall + 4-Beat Macro Anchor Match-Cut Hits
    add_stereo(sfx_l, sfx_r, 4.28, synth_whoosh(0.40, rise=False, bright=1.0), gain=0.28, pan=0.0)
    for idx, t_hit in enumerate([6.75, 7.25, 7.75, 8.25]):
        add_stereo(sfx_l, sfx_r, t_hit, synth_clap_snap(0.085), gain=0.36 + idx * 0.03, pan=(-0.12 if idx % 2 == 0 else 0.12))
        add_stereo(sfx_l, sfx_r, t_hit, synth_ui_click(900 + idx * 210, 0.035), gain=0.28, pan=0.0)

    # S3: Riser into Bright White Stage Flip (9.00s) + Deposit Chime (12.35s)
    add_stereo(sfx_l, sfx_r, 8.65, synth_whoosh(0.38, rise=True, bright=1.25), gain=0.32, pan=0.0)
    add_stereo(sfx_l, sfx_r, 9.00, synth_sub_impact(0.45), gain=0.34, pan=0.0)
    add_stereo(sfx_l, sfx_r, 11.40, synth_ui_click(1650, 0.03), gain=0.26, pan=0.18)
    # Sparkling Solana deposit credited chime (~2s)
    add_stereo(sfx_l, sfx_r, 12.35, synth_chime([587.33, 880.00, 1174.66], spacing=0.065, dur=0.72), gain=0.30, pan=0.0)

    # S4: Live Checkout — Bank Transfer click -> Auto-Detect Ping -> Drawer Whoosh -> 1-Tap Pay -> Paid Chord!
    add_stereo(sfx_l, sfx_r, 14.32, synth_whoosh(0.32, rise=False, bright=1.0), gain=0.24, pan=0.0)
    add_stereo(sfx_l, sfx_r, 15.25, synth_ui_click(1500, 0.03), gain=0.32, pan=-0.15)
    # Bright SPREE pill detection ding
    add_stereo(sfx_l, sfx_r, 16.00, synth_chime([880.0, 1318.5], spacing=0.06, dur=0.45), gain=0.28, pan=0.28)
    add_stereo(sfx_l, sfx_r, 16.85, synth_whoosh(0.28, rise=True, bright=1.1), gain=0.22, pan=0.15)
    # THE HERO MOMENT: 1-Tap "Pay ₦500" click impact at 19.00s!
    add_stereo(sfx_l, sfx_r, 19.00, synth_ui_click(1850, 0.035), gain=0.42, pan=0.2)
    add_stereo(sfx_l, sfx_r, 19.02, synth_sub_impact(0.55), gain=0.52, pan=0.0)
    # Celebratory Naira Paid + Merchant Confirmed harmonic chime at 19.35s!
    add_stereo(sfx_l, sfx_r, 19.35, synth_chime([440.0, 554.37, 659.25, 880.0, 1108.73], spacing=0.055, dur=1.05), gain=0.34, pan=0.0)
    # Email receipt slide-in pop at 21.15s
    add_stereo(sfx_l, sfx_r, 21.15, synth_chime([739.99, 1108.73], spacing=0.05, dur=0.40), gain=0.20, pan=-0.2)

    # S5: 3D Ecosystem Orbital Ribbon swoosh (22.50s)
    add_stereo(sfx_l, sfx_r, 22.25, synth_whoosh(0.45, rise=True, bright=1.2), gain=0.30, pan=-0.2)
    add_stereo(sfx_l, sfx_r, 22.50, synth_sub_impact(0.48), gain=0.36, pan=0.0)
    add_stereo(sfx_l, sfx_r, 23.60, synth_whoosh(0.55, rise=False, bright=0.9), gain=0.16, pan=0.3)

    # S6: Clean Outro Lockup (26.00s) + Final Brand Signature Chime (27.30s)
    add_stereo(sfx_l, sfx_r, 26.00, synth_sub_impact(0.75), gain=0.48, pan=0.0)
    add_stereo(sfx_l, sfx_r, 27.30, synth_chime([554.37, 659.25, 880.0], spacing=0.08, dur=1.25), gain=0.28, pan=0.0)

    # --- 5) Master Mix, Gentle Limiter & Clean Outro Fade ---
    mix_l = mus_l * 0.85 + sfx_l * 0.95
    mix_r = mus_r * 0.85 + sfx_r * 0.95

    # Gentle highpass at 28 Hz to remove DC / subsonic rumble
    mix_l = highpass(mix_l, 28.0, order=2)
    mix_r = highpass(mix_r, 28.0, order=2)

    # Smooth fade-in (40ms) and fade-out (29.2s -> 30.0s)
    t_all = np.linspace(0, DURATION, N, endpoint=False)
    fade_in = np.minimum(1.0, t_all / 0.04)
    fade_out = np.clip((DURATION - t_all) / 0.80, 0.0, 1.0) ** 1.5
    mix_l *= fade_in * fade_out
    mix_r *= fade_in * fade_out

    # Soft-clipping mastering limiter -> target peak -1.0 dBFS (~0.89)
    peak = max(float(np.max(np.abs(mix_l))), float(np.max(np.abs(mix_r))), 1e-6)
    drive = 1.15 / peak
    mix_l = np.tanh(mix_l * drive) * 0.89
    mix_r = np.tanh(mix_r * drive) * 0.89

    stereo = np.stack([mix_l, mix_r], axis=1)
    pcm16 = np.int16(np.clip(stereo, -1.0, 1.0) * 32767)

    out_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "renders", "track.wav")
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    wavfile.write(out_path, SR, pcm16)
    rms_db = 20 * math.log10(float(np.sqrt(np.mean(stereo ** 2))) + 1e-12)
    peak_db = 20 * math.log10(float(np.max(np.abs(stereo))) + 1e-12)
    print(f"Wrote {out_path} | duration={DURATION:.2f}s | sr={SR}Hz | peak={peak_db:.2f} dBFS | rms={rms_db:.2f} dBFS")


if __name__ == "__main__":
    build_audio()
