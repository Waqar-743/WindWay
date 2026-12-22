"""Run from repo root using a temporary kokoro-onnx environment. Pass model and voice pack paths."""
import json, os, sys, subprocess, wave
os.environ['OMP_NUM_THREADS']='2'
from kokoro_onnx import Kokoro
import numpy as np

lines = {
'alpine':['Welcome to the Alpine Loop!'],
'jungle':['The rain has cleared for Canopy Run!'],
'snow':['Next stop, Frostbite Ascent!'],
'town':['Good evening from Old Town!'],
'grid':['All five cars are on the grid.', 'Engines up. Watch the lights!'],
'three':['Three!'], 'two':['Two!'], 'one':['One!'], 'go':['Go!'],
'lead':['Into the lead!', 'Out in front!', 'First place is yours!'],
'pass':['Beautiful pass!', 'Up a place!', 'Slips right through!'],
'lost':['Down a place.', 'They found a gap!', 'One slips by.'],
'final':['Final lap!', 'One lap to go!'],
'hit':['That one connected!', 'Oh, a direct hit!', 'Right on target!'],
'block':['The shield holds!', 'Turned it away!'],
'perfect':['Perfect launch!', 'What a launch!', 'Timed to perfection!'],
'jump':['Look at that air!', 'Flying over the crest!'],
'recover':['Back on track!', 'Back in the fight!'],
'win':['And you take the win!', 'First across the line!'],
'podium':['A place on the podium!', 'A top three finish!'],
'close':['What a finish! Just inches in it!'],
'last':['Fifth today. Come back swinging!', 'Fifth across the line.'],
'finish':['Across the line in fourth!'],
'flat':['A puncture!'],
'skid':['Hang on to it!']
}
tts=Kokoro(*sys.argv[1:3])
voice=tts.get_voice_style('am_michael')*.6+tts.get_voice_style('am_fenrir')*.4
bank={}
cursor=2400
with wave.open('.shots/audio/voice.wav','wb') as out:
    out.setparams((1,2,24000,0,'NONE',''))
    out.writeframes(bytes(cursor*2))
    for key,texts in lines.items():
        bank[key]=[]
        for text in texts:
            path='.shots/audio/'+key+str(len(bank[key]))+'.npy'
            if not os.path.exists(path):
                x,sr=tts.create(text,voice=voice,speed=1.09,lang='en-us')
                assert sr==24000
                np.save(path,x)
            x=np.load(path)
            voiced=np.flatnonzero(abs(x)>.008)
            x=x[max(0,voiced[0]-650):voiced[-1]+1500]
            x=np.tanh(x*.19/np.sqrt(np.mean(x*x)))*.89
            d=len(x)/24000
            print(key,round(d,3),text,flush=True)
            assert .18<d<4 and (key not in ['one','two','three','go'] or d<.95)
            bank[key].append([text,round(cursor/24000,5),round(d,5)])
            out.writeframes((x*32767).astype('<i2').tobytes()+bytes(4800))
            cursor+=len(x)+2400
subprocess.run(['ffmpeg','-loglevel','error','-y','-i','.shots/audio/voice.wav','-b:a','80k','src/audio/voice.mp3'],check=True)
open('src/audio/lines.json','w').write(json.dumps(bank,indent=2)+'\n')
