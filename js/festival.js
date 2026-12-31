// One source for the lifetime of the sound graph. The main mixer controls
// volume, mute, dynamics and suspension just as it does for riding effects.
export function festival(context, mix, clock) {
  const music=context.createGain()
  music.gain.value=0
  music.connect(mix)
  const loop=context.createBufferSource()
  loop.loop=true
  loop.connect(music)
  let active=false, lastBurst=Math.floor((clock()-.85)/14)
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
    music.gain.setTargetAtTime(active ? .31 : 0,context.currentTime,active ? .35 : .06)
  }
  function update(playing){
    fade(playing)
    // The sky blooms before a distant low report reaches the listener.
    const cycle=Math.floor((clock()-.85)/14)
    if(cycle===lastBurst)return
    lastBurst=cycle
    if(!playing)return
    const t=context.currentTime, tone=context.createOscillator(),amp=context.createGain()
    tone.frequency.setValueAtTime(96,t)
    tone.frequency.exponentialRampToValueAtTime(38,t+.39)
    amp.gain.setValueAtTime(.0001,t)
    amp.gain.exponentialRampToValueAtTime(.105,t+.025)
    amp.gain.exponentialRampToValueAtTime(.0001,t+1.35)
    tone.connect(amp).connect(music)
    tone.start(t)
    tone.stop(t+1.4)
  }
  return {update,fade}
}
