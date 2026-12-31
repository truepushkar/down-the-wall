// One source for the lifetime of the sound graph. The main mixer controls
// volume, mute, dynamics and suspension just as it does for riding effects.
// The reports follow the plan of fireworks.js: every burst in the picture is heard a little later, the farther the later and the duller.
export function festival(context, mix, clock, show) {
  const music=context.createGain(), sky=context.createGain()
  music.gain.value=sky.gain.value=0
  music.connect(mix)
  sky.connect(mix)
  const loop=context.createBufferSource()
  loop.loop=true
  loop.connect(music)
  // two seconds of noise serve every boom, crackle and whistle
  const noise=context.createBuffer(1,context.sampleRate*2,context.sampleRate), data=noise.getChannelData(0)
  for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1
  let active=false, voices=0
  async function load(){
    const response=await fetch(new URL('../assets/snd/diwali.m4a',import.meta.url))
    if(!response.ok)throw Error('Diwali music unavailable')
    loop.buffer=await context.decodeAudioData(await response.arrayBuffer())
    loop.start()
  }
  load().catch(error=>console.warn('Optional score:',error.message))
  function fade(playing){
    if(active===playing)return
    active=playing
    const t=context.currentTime
    music.gain.setTargetAtTime(active ? .31 : 0,t,active ? .35 : .06)
    sky.gain.setTargetAtTime(active ? .55 : 0,t,active ? .2 : .06)
  }
  const hiss=(t,length,type,from,to,q,level,attack)=>{
    const source=context.createBufferSource(),filter=context.createBiquadFilter(),amp=context.createGain()
    source.buffer=noise
    filter.type=type
    filter.Q.value=q
    filter.frequency.setValueAtTime(from,t)
    filter.frequency.exponentialRampToValueAtTime(to,t+length)
    amp.gain.setValueAtTime(.0001,t)
    amp.gain.exponentialRampToValueAtTime(level,t+attack)
    amp.gain.exponentialRampToValueAtTime(.0001,t+length)
    source.connect(filter).connect(amp).connect(sky)
    source.start(t,Math.random()*(2-Math.min(1.9,length)),length+.05)
    voices++
    source.onended=()=>{voices--;amp.disconnect()}
  }
  const sounds={
    boom({far,big}){
      const t=context.currentTime,near=Math.min(1.3,520/far),tone=context.createOscillator(),amp=context.createGain()
      hiss(t,1.5,'lowpass',900*near+200,70,.4,.34*near*Math.min(1.3,big),.012)
      tone.frequency.setValueAtTime(92,t)
      tone.frequency.exponentialRampToValueAtTime(34,t+.42)
      amp.gain.setValueAtTime(.0001,t)
      amp.gain.exponentialRampToValueAtTime(.30*near,t+.018)
      amp.gain.exponentialRampToValueAtTime(.0001,t+1.2)
      tone.connect(amp).connect(sky)
      tone.start(t)
      tone.stop(t+1.25)
      tone.onended=()=>amp.disconnect()
    },
    crackle(o){
      sounds.boom(o)
      for(let i=0;i<7;i++)hiss(context.currentTime+.75+Math.random()*1.1,.05,'highpass',2600,3400,.7,.07*Math.min(1.2,520/o.far),.002)
    },
    rise({far}){hiss(context.currentTime,1.2,'bandpass',900,2600,14,.05*Math.min(1.2,520/far),.35)}
  }
  function update(playing){
    fade(playing)
    if(!show)return
    const now=clock(),list=show.sounds
    for(let i=0;i<list.length;){
      const sound=list[i]
      if(sound.t>now){i++;continue}
      list.splice(i,1)
      // late ones (a pause, a stall) and too many at once are left out
      if(playing&&now-sound.t<.25&&voices<14)sounds[sound.kind](sound)
    }
  }
  return {update,fade}
}
