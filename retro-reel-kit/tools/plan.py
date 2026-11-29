#!/usr/bin/env python3
"""spec.json -> film/timeline.json + film/film.json (+ checks). Run from the kit root:

    python3 tools/plan.py film/spec.json [--max 88]

Exit 0 ok, 2 when the film is longer than --max seconds (shorten lines and re-run),
1 on a spec error (message says which scene/step). Durations are computed from text length
so that the Indonesian line can be read comfortably; "dur" on a step overrides.
"""
import json, math, sys, re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILM = ROOT / "film"
BPM = 140.0

def die(msg):
    print("SPEC ERROR:", msg, file=sys.stderr); sys.exit(1)

def nch(s): return len(s or "")

_vo_cache = {}
def vo_len(key):
    """Length in seconds of film/audio/vo/<key>.mp3 (ElevenLabs line), or 0 when absent."""
    if key in _vo_cache: return _vo_cache[key]
    f = FILM / "audio" / "vo" / f"{key}.mp3"
    L = 0.0
    if f.exists() and f.stat().st_size > 1000:
        import subprocess
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(f)], capture_output=True, text=True)
        try: L = float(r.stdout.strip())
        except ValueError: L = 0.0
    _vo_cache[key] = L
    return L

def tri(o, where, need_zh=True):
    for k in ("id", "en", "es") + (("zh",) if need_zh else ()):
        if not isinstance(o.get(k), str) or not o.get(k).strip():
            die(f"{where}: missing text '{k}'")
    if re.search(r"[A-Za-z]", o.get("zh", "")):
        print(f"WARNING {where}: zh contains Latin letters: {o['zh']}")

def main():
    args = sys.argv[1:]
    spec_path = Path(args[0]) if args else FILM / "spec.json"
    max_d = float(args[args.index("--max") + 1]) if "--max" in args else 88.0
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    chars = json.loads((FILM / "assets" / "characters.json").read_text(encoding="utf-8"))
    chars = {k: v for k, v in chars.items() if not k.startswith("_")}
    chars.update(spec.get("new_characters", {}))
    props_js = (FILM / "lib" / "props.js").read_text()
    known_props = set(re.findall(r"^\s{2}([a-z_0-9]+): \{ rows", props_js, re.M)) | set(spec.get("props_custom", {}).keys())
    room_presets = {k: v for k, v in json.loads((FILM / "assets" / "rooms.json").read_text(encoding="utf-8")).items() if not k.startswith("_")}
    room_presets.update(spec.get("rooms_custom", {}))
    known_rooms = set(room_presets)

    cast = {}
    for cid in spec.get("cast", []):
        if cid not in chars: die(f"cast '{cid}' not in assets/characters.json or new_characters")
        cast[cid] = chars[cid]

    t = 0.0
    scenes_out = []
    audio = {"blips": [], "sfx": [], "loops": [], "music": [], "vo": []}
    music_cur = None

    def music(t0, mood):
        nonlocal music_cur
        if music_cur is not None:
            music_cur["t1"] = t0
            if music_cur["t1"] - music_cur["t0"] > 0.05: audio["music"].append(music_cur)
        music_cur = {"t0": t0, "mood": mood} if mood and mood != "none" else None

    for si, sc in enumerate(spec["scenes"]):
        where = f"scene {si}"
        room = sc.get("room", "ruang_usg")
        if isinstance(room, str):
            if room not in room_presets: die(f"{where}: unknown room '{room}' (known: {sorted(known_rooms)})")
            room = json.loads(json.dumps(room_presets[room]))
        if "props" in sc: room["props"] = sc["props"]
        room["props"] = room.get("props", []) + sc.get("add_props", [])
        for k in ("floor", "wall"):
            if k in sc: room[k] = sc[k]
        for p in room["props"]:
            if p["p"] not in known_props: die(f"{where}: unknown prop '{p['p']}'")
        trans = sc.get("trans", "cut" if si == 0 else "fade")
        transT = {"cut": 0.0, "fade": 0.5, "iris": 0.5, "rewind": 1.3}.get(trans, 0.0)
        t0 = t
        mood = sc.get("mood", "upbeat")
        music(t0, mood)
        if trans == "rewind": audio["sfx"].append({"t": t0, "s": "rewind"})
        actors = {k: dict(v) for k, v in sc.get("actors", {}).items()}
        for a in actors:
            if a not in cast: die(f"{where}: actor '{a}' not in cast")
        pos = {a: [v["x"], v["y"]] for a, v in actors.items()}
        cur = t0 + transT
        prev_start = cur
        steps = []
        fx_on = {}
        for ki, st in enumerate(sc.get("steps", [])):
            w = f"{where} step {ki}"
            par = st.get("par", False)
            s0 = prev_start if par else cur
            o = {"t0": round(s0, 3)}
            for k in ("shake", "flash", "mood"):
                if k in st: o[k] = st[k]
            dur = 0.0
            if "say" in st or "narrate" in st:
                tri(st, w)
                o.update({k: st[k] for k in ("id", "en", "es", "zh")})
                if "say" in st:
                    who = st["say"]
                    if who not in cast: die(f"{w}: speaker '{who}' not in cast")
                    o.update({"k": "say", "who": who, "emo": st.get("emo", "normal")})
                    if "emote" in st: o["emote"] = st["emote"]
                    if "emoLabel" in st: o["emoLabel"] = st["emoLabel"]
                else:
                    o.update({"k": "narrate", "label": st.get("label", "★ NARASI")})
                if nch(st["id"]) > 150: die(f"{w}: Indonesian line too long ({nch(st['id'])} > 150 chars)")
                if max(nch(st["en"]), nch(st["es"])) > 130: print(f"WARNING {w}: en/es line long (>130) may be cut to 2 lines")
                if nch(st["zh"]) > 52: print(f"WARNING {w}: zh line long (>52)")
                typeT = max(0.4, nch(st["id"]) / 36.0)
                dur = st.get("dur", min(7.5, max(2.2, 1.0 + nch(st["id"]) / 20.0)))
                key = f"s{si}_{ki:02d}"
                L = vo_len(key)
                if L:   # voiced line: text types along with the voice, the step lasts the voice + a beat
                    typeT = min(typeT, max(0.4, L * 0.85))
                    dur = st.get("dur", max(L + 0.6, 0.8 + nch(st["id"]) / 26.0))
                    o["vo"] = {"t0": round(s0 + 0.05, 3), "t1": round(s0 + 0.05 + L, 3)}
                    audio["vo"].append({"t": round(s0 + 0.05, 3), "key": key})
                o["typeT"] = round(typeT, 3)
                pitch = cast[st["say"]].get("blip", 700) if "say" in st else 1100
                k = 0.0
                while k < typeT and not L:
                    audio["blips"].append({"t": round(s0 + k, 3), "f": pitch}); k += 0.065
                if o.get("emote") in ("!", "!?"): audio["sfx"].append({"t": s0, "s": "alert"})
                if o.get("emote") == "?": audio["sfx"].append({"t": s0, "s": "question"})
            elif "move" in st:
                who = st["move"]
                if who not in pos: die(f"{w}: '{who}' is not on stage in this scene")
                x0, y0 = pos[who]; x1, y1 = st["to"]
                via = st.get("via", "xy")
                mid = [x1, y0] if via == "xy" else [x0, y1]
                path = [[x0, y0]] + ([mid] if mid not in ([x0, y0], [x1, y1]) else []) + [[x1, y1]]
                dist = abs(x1 - x0) + abs(y1 - y0)
                speed = st.get("speed", 8.0 if st.get("run") else 4.5)
                dur = st.get("dur", max(0.3, dist / speed))
                o.update({"k": "move", "who": who, "path": path, "run": bool(st.get("run"))})
                if "face" in st: o["face"] = st["face"]
                pos[who] = [x1, y1]
                k = 0.0
                while k < dur: audio["sfx"].append({"t": round(s0 + k, 3), "s": "step"}); k += 0.13 if st.get("run") else 0.22
            elif "face" in st:
                o.update({"k": "face", "who": st["face"], "dir": st["dir"]})
            elif "emote" in st:
                o.update({"k": "emote", "who": st["emote"], "e": st.get("e", "!")})
                dur = 0.0
                o["t1"] = round(s0 + st.get("dur", 1.4), 3)
                audio["sfx"].append({"t": s0, "s": {"!": "alert", "!?": "alert", "?": "question", "vein": "angry", "...": "dots", "heart": "chime", "idea": "chime", "note": "chime", "drop": "dots", "x": "buzzer", "ok": "chime"}.get(o["e"], "alert")})
                dur = st.get("block", 0.0)
            elif "fx" in st:
                o.update({"k": "fx", "fx": st["fx"], "on": st.get("on", True)})
                for kk in ("at", "from", "to", "kind", "size", "w", "h"):
                    if kk in st: o[kk] = st[kk]
                key = (st["fx"], json.dumps(st.get("at")), st.get("from"))
                if st["fx"] in ("fire", "alarm", "spray", "electric", "stink", "bubbles"):
                    snd = {"fire": "fire", "alarm": "alarm", "spray": "spray_" + st.get("kind", "water"), "electric": "electric", "stink": None, "bubbles": None}[st["fx"]]
                    if snd:
                        if o["on"]: fx_on[key] = {"t0": s0, "s": snd}
                        elif key in fx_on: audio["loops"].append({**fx_on.pop(key), "t1": s0})
                        else:
                            for kk2 in list(fx_on):
                                if kk2[0] == st["fx"]: audio["loops"].append({**fx_on.pop(kk2), "t1": s0})
                if st["fx"] == "explosion" and o["on"]: audio["sfx"].append({"t": s0, "s": "explode"})
                dur = st.get("dur", 0.0)
            elif "prop" in st:
                o.update({"k": "prop", "op": st["prop"]})
                for kk in ("name", "to", "p", "x", "y"):
                    if kk in st: o[kk] = st[kk]
                for nm in (st.get("to"), st.get("p")):
                    if nm and nm not in known_props: die(f"{w}: unknown prop '{nm}'")
            elif "hold" in st:
                o.update({"k": "hold", "who": st["hold"], "item": st.get("item")})
                if st.get("item") and st["item"] not in known_props: die(f"{w}: unknown prop '{st['item']}'")
                if st.get("item"): audio["sfx"].append({"t": s0, "s": "pickup"})
            elif "menu" in st:
                m = st["menu"]
                opts = []
                for oi, op in enumerate(m["options"]):
                    if isinstance(op, str): op = {"id": op}
                    opts.append(op)
                pick = int(m.get("pick", 0))
                cursor = [[round(s0, 3), 0]]
                tt = s0 + 0.7
                seq = list(range(1, pick + 1)) if pick > 0 else ([1, 0] if len(opts) > 1 else [])
                if pick > 0 and m.get("hesitate", True) and pick + 1 < len(opts): seq = list(range(1, pick + 2)) + [pick]
                for idx in seq:
                    cursor.append([round(tt, 3), idx]); audio["sfx"].append({"t": tt, "s": "cursor"}); tt += 0.5
                selT = tt + 0.25
                audio["sfx"].append({"t": selT, "s": "select"})
                v = st.get("verdict")
                if v == "wrong": audio["sfx"].append({"t": selT + 0.35, "s": "buzzer"})
                if v == "right": audio["sfx"].append({"t": selT + 0.35, "s": "chime"})
                dur = st.get("dur", selT - s0 + 1.0)
                o.update({"k": "menu", "options": opts, "pick": pick, "cursor": cursor, "selT": round(selT, 3), "verdict": v})
            elif "banner" in st:
                style = st["banner"]
                for kk in ("id",):
                    if not st.get(kk): die(f"{w}: banner needs 'id'")
                o.update({"k": "banner", "style": style, **{k: st.get(k, "") for k in ("id", "en", "es", "zh")}})
                if "pos" in st: o["pos"] = st["pos"]
                dur = st.get("dur", 1.9 if style == "hook" else 2.4)
                snd = {"hook": "stinger", "gameover": None, "clear": None, "wrong": "buzzer", "right": "chime", "info": "whoosh", "chapter": "whoosh"}.get(style)
                if snd: audio["sfx"].append({"t": s0, "s": snd})
                if style == "gameover":
                    music(s0, None); audio["sfx"].append({"t": s0, "s": "jingle_over"})
                if style == "clear":
                    music(s0, None); audio["sfx"].append({"t": s0, "s": "jingle_clear"}); music(s0 + 2.0, "victory")
            elif "tips" in st:
                tp = st["tips"]
                items = tp["items"]
                for ii, it in enumerate(items): tri(it, f"{w} item {ii}")
                itemT = []
                tt = s0 + 1.0
                itemVo = []
                for ii, it in enumerate(items):
                    itemT.append(round(tt, 3)); audio["sfx"].append({"t": tt, "s": "pop"})
                    L = vo_len(f"s{si}_{ki:02d}_tip{ii}")
                    kk = 0.0
                    while kk < nch(it["id"]) / 36.0 and not L: audio["blips"].append({"t": round(tt + 0.3 + kk, 3), "f": 1100}); kk += 0.065
                    if L:
                        audio["vo"].append({"t": round(tt + 0.25, 3), "key": f"s{si}_{ki:02d}_tip{ii}"})
                        itemVo.append({"t0": round(tt + 0.25, 3), "t1": round(tt + 0.25 + L, 3)})
                    else: itemVo.append(None)
                    tt += max(1.2 + nch(it["id"]) / 18.0, L + 0.8) if L else 1.2 + nch(it["id"]) / 18.0
                dur = st.get("dur", tt - s0 + 0.8)
                o.update({"k": "tips", "title": tp.get("title", {"id": "TIPS"}), "items": items, "itemT": itemT, "itemVo": itemVo})
                audio["sfx"].append({"t": s0, "s": "whoosh"})
            elif "hp" in st:
                o.update({"k": "hp", "value": st["hp"]})
                audio["sfx"].append({"t": s0, "s": "damage"})
            elif "wait" in st:
                o.update({"k": "wait"}); dur = float(st["wait"])
            elif "show" in st:
                o.update({"k": "show", "who": st["show"]})
            elif "hide" in st:
                o.update({"k": "hide", "who": st["hide"]})
            else:
                die(f"{w}: unknown step {list(st.keys())}")
            if "mood" in st: music(s0, st["mood"])
            for s in ([st["sfx"]] if isinstance(st.get("sfx"), str) else st.get("sfx", [])):
                audio["sfx"].append({"t": s0, "s": s})
            if st.get("shake"): audio["sfx"].append({"t": s0, "s": "thud"})
            if "t1" not in o: o["t1"] = round(s0 + dur, 3)
            steps.append(o)
            prev_start = s0
            cur = max(cur, s0 + dur) if par else s0 + dur
        end = cur + sc.get("tail", 0.4)
        for v in fx_on.values(): audio["loops"].append({**v, "t1": end})
        scenes_out.append({"t0": round(t0, 3), "t1": round(end, 3), "room": room, "actors": actors, "trans": trans,
                           "transT": transT, "mood": mood, "hp": sc.get("hp"), "steps": steps})
        t = end
    # ending card
    Lend = vo_len("ending")
    e0 = t; e1 = t + max(float(spec.get("ending_dur", 5.5)), (0.6 + Lend + 1.4) if Lend else 0)
    music(e0, "ending")
    audio["sfx"].append({"t": e0, "s": "whoosh"})
    music(e1, None)
    line = spec.get("ending_line") or {"id": "Ingat ya: tenang, ikuti prosedur, keselamatan nomor satu!", "en": "Remember: stay calm, follow procedure, safety first!", "es": "Recuerda: calma, sigue el protocolo, ¡la seguridad primero!", "zh": "记住：保持冷静，遵守流程，安全第一！"}
    tri(line, "ending_line")
    endline = {"k": "narrate", "label": "★ PESAN", "t0": e0 + 0.6, "t1": e1, "typeT": max(0.4, nch(line["id"]) / 32.0), **line}
    if Lend:
        endline["typeT"] = min(endline["typeT"], max(0.4, Lend * 0.85))
        endline["vo"] = {"t0": round(e0 + 0.65, 3), "t1": round(e0 + 0.65 + Lend, 3)}
        audio["vo"].append({"t": round(e0 + 0.65, 3), "key": "ending"})
    k = 0.0
    while k < endline["typeT"] and not Lend: audio["blips"].append({"t": round(e0 + 0.6 + k, 3), "f": 1100}); k += 0.065
    D = round(e1, 3)
    tl = {"duration": D, "ep": spec.get("ep", "EP"), "title": spec["title"], "quest": spec.get("quest", ""),
          "cast": cast, "props_custom": spec.get("props_custom", {}), "disclaimer": spec.get("disclaimer"),
          "scenes": scenes_out, "ending": {"t0": round(e0, 3), "t1": D, "line": endline}, "audio": audio,
          "seed": spec.get("seed", 1), "bpm": BPM}
    (FILM / "timeline.json").write_text(json.dumps(tl, ensure_ascii=False, indent=1), encoding="utf-8")
    (FILM / "film.json").write_text(json.dumps({"title": spec["title"], "duration": D, "formats": ["9x16"], "poster": min(3.0, D / 2)}, indent=1))
    print(f"plan: {len(scenes_out)} scenes, duration {D:.2f}s, {len(audio['sfx'])} sfx, {len(audio['blips'])} blips, {len(audio['vo'])} voiced lines, music {[(m['mood'], round(m['t0'],1), round(m['t1'],1)) for m in audio['music']]}")
    for s in scenes_out:
        print(f"  scene {s['t0']:6.2f}-{s['t1']:6.2f}  {s['trans']:6s} mood={s['mood']}")
    if D > max_d:
        print(f"TOO LONG: {D:.1f}s > {max_d}s. Shorten lines or remove steps.", file=sys.stderr); sys.exit(2)
    if D < 25: print("WARNING: very short film (< 25 s)")

if __name__ == "__main__":
    main()
