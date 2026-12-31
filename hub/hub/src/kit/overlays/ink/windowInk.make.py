#!/usr/bin/env python3
"""Draws the land of a window's head in the ink hand of Home's planet: dots, thin lines, one square = 2 page pixels.
Run: python3 windowInk.make.py   (writes planet-light.webp and planet-dark.webp beside itself, transparent ground)"""
import os
import numpy as np
from PIL import Image

W, H = 150, 56                      # squares; the ground is the lower edge, which is the line under the head
CX, CY, R = 70, 62, 44              # the planet
RX, RY, A, B, TILT = 74, 37, 70, 7, -10   # its ring; both ends close inside the picture
BAYER = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16
y, x = np.mgrid[0:H, 0:W].astype(float)
dots = np.tile(BAYER, (H // 4 + 1, W // 4 + 1))[:H, :W]

THEMES = {  # dot, outline, ring, faint ring; where the dots lie: the shade by day, the light by night
    'light': ('#979794', '#858583', '#777775', '#c4c4c1', lambda nx, ny: np.clip(.13 + .34 * (nx * .75 + ny * .35 + .25), .05, .5)),
    'dark': ('#53534f', '#6e6e6a', '#7a7a75', '#474744', lambda nx, ny: np.clip(.34 - .36 * (nx * .7 + ny * .5 + .2), .05, .5)),
}
rgb = lambda c: [int(c[i:i + 2], 16) for i in (1, 3, 5)]


def paint(dot, line, ring, faint, tone):
    im = np.zeros((H, W, 4), np.uint8)
    put = lambda where, c: im.__setitem__(where, rgb(c) + [255])
    d = np.hypot(x - CX, y - CY)
    put((d < R) & (dots < tone((x - CX) / R, (y - CY) / R)), dot)
    put((d >= R) & (d < R + 7) & (x < CX + 22) & (dots == 0), dot)      # air on the lit side
    t = np.radians(TILT)
    # the ring as fine points along three ellipses: the far half goes behind the planet
    for k, c in ((1.06, faint), (.94, faint), (1.0, ring)):
        for a in np.linspace(0, 2 * np.pi, 2400):
            u, v = A * k * np.cos(a), B * k * np.sin(a)
            px, py = round(RX + u * np.cos(t) - v * np.sin(t)), round(RY + u * np.sin(t) + v * np.cos(t))
            if 0 <= px < W and 0 <= py < H and (v > 0 or np.hypot(px - CX, py - CY) >= R):
                im[py, px] = rgb(c) + [255]
    put((d >= R - .5) & (d < R + .5) & (im[..., 3] == 0), line)
    for px, py in ((CX, CY),):
        a = np.linspace(np.pi, 2 * np.pi, 1200)
        for u, v in zip(np.round(px + R * np.cos(a)).astype(int), np.round(py + R * np.sin(a)).astype(int)):
            if 0 <= u < W and 0 <= v < H:
                im[v, u] = rgb(line) + [255]
    return im


here = os.path.dirname(os.path.abspath(__file__))
for name, args in THEMES.items():
    Image.fromarray(paint(*args)).resize((W * 2, H * 2), Image.NEAREST).save(f'{here}/planet-{name}.webp', lossless=True, method=6)
