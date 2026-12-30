import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile,midi,PPQ} from './timeline.ts'
const load=name=>JSON.parse(readFileSync(new URL('../examples/'+name+'.piano.json',import.meta.url)))
const song=load('valcik'), t=compile(song), demo=compile(load('test'))
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b)
test('pitch',()=>{
  assert.deepEqual(['A0','B4','Bb4','E#5','F5','Db3','C#3','C8'].map(midi),[21,71,70,77,77,49,49,108])
  for(const p of ['H4','C0','C#8','A10','C-1'])assert.throws(()=>midi(p))
})
test('repeat order',()=>{
  assert.equal(t.slots.length,50)
  assert.deepEqual([0,2,18,34,42,49].map(i=>[t.slots[i].bar,t.slots[i].visit]),[[1,1],[3,1],[3,2],[19,1],[19,2],[26,2]])
  assert.equal(t.notes.length,390)
  assert.equal(t.notes.filter(n=>n.hand==='L').length,238)
  assert.equal(t.total,150*PPQ)
  close(t.seconds,690/7)
  close(t.seconds/.75,920/7)
})
test('all note times round trip',()=>{
  for(const map of [t,demo])for(const n of map.notes){
    for(const k of ['start','keyUp','writtenEnd','release'])close(n[k],map.tickAt(map.timeAt(n[k])))
  }
})
test('key lift and pedal',()=>{
  const n=t.notes[0]
  assert.equal(n.keyUp,Math.round(.76*PPQ))
  assert.equal(n.release,Math.round(2.95*PPQ))
  assert.equal(n.writtenEnd,3*PPQ)
  assert.equal(demo.notes[0].finger,5)
  assert.equal(demo.notes[0].release,3.5*PPQ)
})
test('ties across tempo and repeats',()=>{
  assert.equal(demo.seconds,12)
  const tie=demo.notes.find(n=>n.pitch==='E#5')
  close(demo.timeAt(tie.keyUp)-demo.timeAt(tie.start),1.5)
  assert.equal(t.notes.filter(n=>n.hand==='R'&&t.slots[n.slot].bar===18).length,0)
  assert.equal(t.notes.filter(n=>n.hand==='R'&&n.start<t.slots[17].start&&n.keyUp>t.slots[17].start).length,3)
})
test('reject invalid semantics',()=>{
  for(const change of [s=>s.order[2][1]=27,s=>s.bars[0].L[0][4]=4,s=>s.bars[0].L[1][2]='C4 B#3',s=>s.bars[17].R.push([2,2,'D4',64]),s=>s.bars[1].pedal=[[1,.5]],s=>s.bars[0].L.push([3,1,'A5',64]),s=>s.tempos.reverse(),s=>s.bars[0].L[1].push([1])]){
    const s=structuredClone(song)
    change(s)
    assert.throws(()=>compile(s))
  }
})
