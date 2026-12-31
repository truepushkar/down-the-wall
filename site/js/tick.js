// const t=ticker(); ... await t()   inside long loops: gives the page a breath whenever 10 ms have passed, so the loading animation never freezes
const ch = new MessageChannel, Q = [];
ch.port1.onmessage = () => Q.shift()()
export const ticker = (ms=10) => {
  let a = performance.now();
  return() => {
    if (performance.now()-a < ms) return;
    return new Promise(r => {
      Q.push(() => {
        a = performance.now();
        r()
      });
      ch.port2.postMessage(0)
    })
  }
}
