import sys
sys.path.insert(0, sys.argv[1]); sys.path.insert(0, sys.argv[1] + "/pylib")
from make_cross import *

def fahne(shape, T, w, red_h, cap_max, pad=2.4):
    # bands: red top, gold middle (taller than arm), green bottom; cream cross; URL on the cream bar
    gold_top, gold_bot = C - w/2 - red_h, C + w/2 + red_h
    clip = (f'<circle cx="{C}" cy="{C}" r="28"/>' if shape == "round" else f'<rect width="56" height="56"/>')
    b = [f'<clipPath id="k">{clip}</clipPath><g clip-path="url(#k)">',
         f'<rect width="56" height="{f(gold_top + 0.2)}" fill="{RED}"/>',
         f'<rect y="{f(gold_bot - 0.2)}" width="56" height="{f(56 - gold_bot + 0.2)}" fill="{GREEN}"/>',
         f'<rect y="{f(gold_top)}" width="56" height="{f(gold_bot - gold_top)}" fill="{GOLD}"/></g>',
         f'<path d="{cross_d(C, C, T, w, 0, 0)}" fill="{CREAM}"/>']
    cap = min(cap_max, (T - 2*pad) / text_width(URL, 1.0, 0.01))
    b.append(text(URL, C, C + cap/2, cap, INK, "middle", 0.01))
    return "".join(b), cap

for name, args in {"fahne-square": ("square", 42, 12.6, 4.2, 7.0), "fahne-round": ("round", 39, 11.7, 4.0, 6.6)}.items():
    body, cap = fahne(*args)
    (Path(sys.argv[1]) / f"{name}.svg").write_text(svg(body, name))
    render(Path(sys.argv[1]) / f"{name}.svg", Path(sys.argv[1]) / f"{name}.png", 600, "#e7e3dd")
    print(name, cap)
