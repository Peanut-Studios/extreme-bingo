#!/usr/bin/env python3
"""Records the PA announcer: Kokoro TTS (Apache 2.0) through a bad horn speaker in a concrete room.

Usage: python3 tools/voice.py <kokoro.onnx> <voices.bin>
Needs: pip install kokoro-onnx numpy scipy. Model files are in the kokoro-onnx GitHub release "model-files-v1.0".
Writes game/assets/voice.bin (12 kHz mono mu-law, all clips back to back) and game/js/voice_index.js.
"""
import json
import sys
from pathlib import Path

import numpy as np
from kokoro_onnx import Kokoro
from scipy.signal import butter, fftconvolve, resample_poly, sosfilt

ROOT = Path(__file__).resolve().parent.parent
RATE = 12000
WORDS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
         "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"]
WORDS += ["twenty " + w for w in WORDS[:9]] + ["thirty"] + ["thirty " + w for w in WORDS[:5]]
SPOKEN = {"B": "Bee", "I": "Eye", "N": "En", "G": "Gee", "O": "Oh"}

calls = {f"n{i + 1}": f"{SPOKEN['BINGO'[i // 7]]}, {WORDS[i]}." for i in range(35)}
lines = {
    "gold": "Gold ball.", "bomb": "Bomb!",
    "pick": "Pick your contraband.",
    "r0": "Intake. Eyes down.", "r1": "Lockdown. Fifty left.", "r2": "Crush. Twenty five left.", "r3": "The pit. Ten left.",
    "duel": "Two cards left. Finish it.",
    "b1": "Bingo!", "b2": "Double!", "b3": "Triple!", "b4": "Quadruple!", "b5": "Massacre!",
    "ceiling": "Ceiling!", "danger": "You are running out of lines.",
    "ko1": "Buried.", "ko2": "Into the wall.", "ko3": "Entombed.", "ko4": "Next.",
    "dead": "You are entombed.", "win": "Last card standing. You live.", "rites": "Not yet.",
    "nobody": "Nobody leaves. Sit down.", "wake": "Good morning. Sit down.", "door": "The door is open. One level up.", "out": "You may leave.",
    "walls": "The walls are moving.",
    "exact": "Dead on.", "cover": "Blocked.", "loaded": "Somebody is loaded.", "next": "Next. Sit down.",
}


def trim(a, floor=0.012):
    on = np.where(np.abs(a) > floor)[0]
    return a[max(0, on[0] - 60):on[-1] + 400]


def room(seconds, seed):
    rng = np.random.default_rng(seed)
    n = int(seconds * RATE)
    ir = rng.standard_normal(n) * np.exp(-np.linspace(0, 6.5, n))
    for ms, g in ((23, 3.0), (41, 2.2), (67, 1.6)):  # slap back from bare walls
        ir[int(ms / 1000 * RATE)] += g * 3
    return ir / np.sqrt((ir ** 2).sum())


def pa(a, sr, wet, tail, seed):
    a = resample_poly(a, 100, int(sr * 0.93 / RATE * 100))  # slower and lower than the source voice
    a = trim(a / np.abs(a).max())
    a = sosfilt(butter(3, [260, 4200], "bandpass", fs=RATE, output="sos"), a)
    a = a / np.abs(a).max()
    a = np.tanh(a * 4.5) * 0.8  # an overdriven horn
    a = sosfilt(butter(2, [300, 3900], "bandpass", fs=RATE, output="sos"), a)
    dry = np.concatenate([a, np.zeros(int(tail * RATE))])
    out = dry + wet * fftconvolve(dry, room(tail + 0.2, seed))[:len(dry)]
    out *= np.minimum(1, np.linspace(len(out) / 600, 0, len(out)))
    return out / np.abs(out).max() * 0.95


def mulaw(a):
    y = np.sign(a) * np.log1p(255 * np.abs(a)) / np.log(256)
    return np.round((y + 1) * 127.5).astype(np.uint8)


k = Kokoro(sys.argv[1], sys.argv[2])
blob, index, at = [], {}, 0
for seed, (key, text) in enumerate([*calls.items(), *lines.items()]):
    call = key in calls or key in ("gold", "bomb")
    a, sr = k.create(text, voice="bm_lewis", speed=1.25 if call else 0.95, lang="en-gb")
    x = mulaw(pa(np.asarray(a, dtype=float), sr, 0.22 if call else 0.4, 0.16 if call else 0.7, seed))
    blob.append(x)
    index[key] = [at, len(x)]
    at += len(x)
    print(key, text, round(len(x) / RATE, 2))
(ROOT / "game/assets/voice.bin").write_bytes(np.concatenate(blob).tobytes())
(ROOT / "game/js/voice_index.js").write_text(
    "// Made by tools/voice.py: where each announcer clip sits in assets/voice.bin, [start, length] in samples.\n"
    f"export const VOICE_RATE = {RATE};\nexport const VOICE = {json.dumps(index)};\n")
print("total KB", at // 1024)
