#!/usr/bin/env python3
"""List every line that gets a voice (dialogue, narration, tips, ending) -> film/vo/lines.json

    python3 tools/vo_lines.py film/spec.json

Each entry: key (file name stem), who, voice_id, model, text (what to send to ElevenLabs:
Indonesian line, an emotion tag for eleven_v3, the step's optional "tts" spelling override),
chars. Generate each line with creative_generate_speech (generations_count 1) and save the audio
as film/audio/vo/<key>.mp3. plan.py then fits every step to its audio length, audio.py lays the
voices on the grid and mix.mjs ducks the music under them. Lines without a file stay silent
(typewriter blips), so a partial set still renders.
"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FILM = ROOT / "film"

def main():
    spec_path = Path(sys.argv[1]) if len(sys.argv) > 1 else FILM / "spec.json"
    spec = json.loads(spec_path.read_text(encoding="utf-8"))
    chars = json.loads((FILM / "assets" / "characters.json").read_text(encoding="utf-8"))
    chars.update(spec.get("new_characters", {}))
    V = json.loads((FILM / "assets" / "voices.json").read_text(encoding="utf-8"))
    model, narr, tags = V["model"], V["narrator"]["id"], V["emo_tag"]
    out = []

    def add(key, who, voice, txt, emo=None, tts=None):
        t = (tts or txt).strip()
        tag = tags.get(emo or "", "")
        text = f"{tag} {t}".strip() if model in ("eleven_v3", "eleven_v4") and tag else t
        out.append({"key": key, "who": who, "voice_id": voice, "model": model, "text": text, "chars": len(text)})

    for si, sc in enumerate(spec["scenes"]):
        for ki, st in enumerate(sc.get("steps", [])):
            key = f"s{si}_{ki:02d}"
            if "say" in st:
                v = (chars.get(st["say"], {}).get("voice") or {}).get("id")
                if not v: print(f"WARNING: {st['say']} has no voice in characters.json; line {key} stays silent"); continue
                add(key, st["say"], v, st["id"], st.get("emo"), st.get("tts"))
            elif "narrate" in st:
                add(key, "narator", narr, st["id"], st.get("emo"), st.get("tts"))
            elif "tips" in st:
                for ii, it in enumerate(st["tips"]["items"]):
                    add(f"{key}_tip{ii}", "narator", narr, it["id"], None, it.get("tts"))
    e = spec.get("ending_line")
    if e: add("ending", "narator", narr, e["id"], None, e.get("tts"))
    (FILM / "vo").mkdir(exist_ok=True)
    (FILM / "audio" / "vo").mkdir(parents=True, exist_ok=True)
    (FILM / "vo" / "lines.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    tot = sum(x["chars"] for x in out)
    print(f"{len(out)} voiced lines, {tot} characters total -> film/vo/lines.json")
    for x in out: print(f"  {x['key']:12s} {x['who']:8s} {x['chars']:3d}  {x['text']}")

if __name__ == "__main__":
    main()
