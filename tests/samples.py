"""Check the actual sample bytes shipped inside Klavir.html."""
import array
import base64
import math
import re
import subprocess
from pathlib import Path

html = Path("dist/Klavir.html").read_bytes()
embedded = re.search(rb"data:audio/ogg;base64,([A-Za-z0-9+/=]+)", html)
assert embedded, "Missing inline audio"
audio = base64.b64decode(embedded[1], validate=True)
assert audio == Path("src/piano.ogg").read_bytes()
pcm = array.array("h",subprocess.check_output(
    ["ffmpeg","-v","error","-i","pipe:0","-ac","1","-ar","24000","-f","s16le","pipe:1"],
    input=audio))
size = 8*24000
assert len(pcm)==30*size
for i in range(30):
    peak=max(abs(s) for s in pcm[i*size:i*size+4800])
    assert 100<peak<32767,(i,peak)

# Estimate the A4 fundamental, ignoring the initial hammer transient.
samples=pcm[16*size+2000:16*size+24000]
def power(hz):
    coefficient=2*math.cos(2*math.pi*hz/24000)
    first=second=0.
    for sample in samples:
        first,second=sample+coefficient*first-second,first
    return first**2+second**2-coefficient*first*second

pitch=max((k/10 for k in range(4200,4601)),key=power)
assert abs(pitch-440)<1,pitch
print(f"30 vzoriek, 240 s, odhad základnej frekvencie A4 {pitch:.1f} Hz")
