"""Render isolated FluidR3 piano keys, every third semitone, 8 s per key."""
import ctypes as c
import subprocess
lib=c.CDLL('libfluidsynth.so.3')
P=c.c_void_p
lib.new_fluid_settings.restype=P
settings=P(lib.new_fluid_settings())
lib.fluid_settings_setnum(settings,b'synth.sample-rate',c.c_double(24000))
for key in (b'synth.reverb.active',b'synth.chorus.active'):
    lib.fluid_settings_setint(settings,key,0)
lib.new_fluid_synth.restype=P
s=P(lib.new_fluid_synth(settings))
assert lib.fluid_synth_sfload(s,b'/usr/share/soundfonts/FluidR3_GM.sf2',1)>=0
size=24000*8
left,right=(c.c_short*size)(),(c.c_short*size)()
with subprocess.Popen('ffmpeg -loglevel error -y -f s16le -ar 24000 -ac 1 -i - -c:a libvorbis -q:a 5 src/piano.ogg'.split(),stdin=subprocess.PIPE) as proc:
    for key in range(21,109,3):
        lib.fluid_synth_all_sounds_off(s,0)
        lib.fluid_synth_noteon(s,0,key,90)
        lib.fluid_synth_write_s16(s,size,left,0,1,right,0,1)
        proc.stdin.write(bytes(left))
assert proc.returncode==0
