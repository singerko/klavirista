// Pure reference compiler. Validate untrusted input against piano.schema.json first.
export type Hand = 'L' | 'R'
export type Attack = [number, number, string, number, number?, number[]?]
export interface Bar {
  id: number
  length?: number
  L: Attack[]
  R: Attack[]
  pedal?: [number,number][]
}
export interface Piece {
  version: 1
  title: string
  meter: [number,number]
  tempos: [number,number,string][]
  order: [number,number,number][]
  bars: Bar[]
  review?: {bar:number,hand:Hand,at:number,message:string}[]
}
export const PPQ=960
const tick=(q:number)=>Math.round(q*PPQ)
function check(ok:boolean, path:string):void { if (!ok) throw new Error(path) }
export function midi(pitch:string):number {
  const match=/^([A-G])([b#]?)([0-8])$/.exec(pitch)
  if(!match) throw new Error('Pitch '+pitch)
  const [,letter,sign,oct]=match
  const n=12*(Number(oct)+1)+'C D EF G A B'.indexOf(letter)+(sign==='#'?1:sign==='b'?-1:0)
  check(n>=21 && n<=108,'A0..C8: '+pitch)
  return n
}
interface Slot {
  bar:number; index:number; visit:number; bpm:number; label:string
  start:number; end:number; sec:number
}
interface KeyEvent {
  id:number; slot:number; hand:Hand; pitch:string; midi:number; finger?:number; velocity:number
  start:number; keyUp:number; writtenEnd:number; release:number
}
export function compile(s:Piece){
  const count=s.bars.length
  const lens=s.bars.map((bar,i)=>{
    check(bar.id===i+1,'bars['+i+'].id')
    return tick(bar.length??s.meter[0]*4/s.meter[1])
  })
  check(s.tempos[0]?.[0]===1,'tempos[0]')
  const tempoByBar=new Map<number,[number,number,string]>()
  s.tempos.forEach((v,i)=>{
    check(v[0]<=count && (i===0||s.tempos[i-1][0]<v[0]),'tempos['+i+']')
    tempoByBar.set(v[0],v)
  })
  let tempo=s.tempos[0]
  const tempoList=s.bars.map(b=>tempo=tempoByBar.get(b.id)??tempo)
  const visits=Array(count).fill(0) as number[]
  const slots:Slot[]=[]
  let total=0,seconds=0
  for (const [a,b,n] of s.order){
    check(a<=b && b<=count && slots.length+(b-a+1)*n<=10000,'order')
    for(let i=0;i<n;i++) for(let k=a-1;k<b;k++){
      const [,bpm,label]=tempoList[k]
      slots.push({index:slots.length,bar:k+1,visit:++visits[k],bpm,label,start:total,end:total+lens[k],sec:seconds})
      total+=lens[k]
      seconds+=lens[k]*60/(bpm*PPQ)
    }
  }
  check(visits.every(v=>v>0),'Missing bar in order')
  for(const r of s.review??[])check(r.bar<=count && tick(r.at)<lens[r.bar-1],'review')
  const notes:KeyEvent[]=[],pedals:{down:number,up:number}[]=[]
  const stops=slots.map(sl=>sl.end)
  for(let i=slots.length-2;i>=0;i--)
    if(slots[i+1].bar===slots[i].bar+1)stops[i]=stops[i+1]
  for(const sl of slots){
    const bar=s.bars[sl.bar-1], limit=stops[sl.index]
    for(const [a,b] of bar.pedal??[]){
      const down=sl.start+tick(a),up=sl.start+tick(b)
      check(down<sl.end && up>down && up<=limit,'pedal '+bar.id)
      check(!pedals.length||pedals[pedals.length-1].up<=down,'pedal overlap '+bar.id)
      pedals.push({down,up})
      check(pedals.length<=100000,'Too many pedals')
    }
    for(const hand of ['L','R'] as const) {
      for(const [i,[at,len,pitches,velocity,hold=len,fingers]] of bar[hand].entries()){
        const path='bars['+(bar.id-1)+'].'+hand+'['+i+']'
        const start=sl.start+tick(at),writtenEnd=start+tick(len),keyUp=start+tick(hold)
        check(start<sl.end && keyUp>start && keyUp<=writtenEnd && writtenEnd<=limit,path+' timing')
        const keys=pitches.split(' ')
        check(!fingers||fingers.length===keys.length,path+' fingers')
        for(const [j,pitch] of keys.entries()){
          const id=notes.length
          check(id<100000,'Too many notes')
          notes.push({id,slot:sl.index,hand,pitch,midi:midi(pitch),finger:fingers?.[j],velocity,start,keyUp,writtenEnd,release:keyUp})
        }
      }
    }
  }
  notes.sort((a,b)=>a.start-b.start||a.midi-b.midi)
  const last=new Map<number,KeyEvent>()
  for(const n of notes){
    const prev=last.get(n.midi)
    check(!prev||prev.keyUp<=n.start,'Overlapping key '+n.pitch+' bar '+slots[n.slot].bar)
    last.set(n.midi,n)
    const p=pedals[floorIndex(pedals,n.keyUp,x=>x.down)]
    if(p && n.keyUp<p.up)n.release=p.up
  }
  function timeAt(t:number){
    check(t>=0 && t<=total,'tick')
    const sl=slots[floorIndex(slots,t,x=>x.start)]
    return sl.sec+(t-sl.start)*60/(sl.bpm*PPQ)
  }
  function tickAt(sec:number){
    check(sec>=0 && sec<=seconds+1e-8,'sec')
    const sl=slots[floorIndex(slots,sec,x=>x.sec)]
    return Math.min(total,sl.start+(sec-sl.sec)*sl.bpm*PPQ/60)
  }
  return {notes,pedals,slots,total,seconds,timeAt,tickAt}
}
function floorIndex<T>(a:T[],v:number,key:(item:T)=>number){
  let l=0,r=a.length
  while(l<r){
    const m=(l+r)>>>1
    if(key(a[m])<=v)l=m+1
    else r=m
  }
  return l-1
}
