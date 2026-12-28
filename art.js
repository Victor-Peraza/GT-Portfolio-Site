// The opening, idle, light switch and replay share the same decoded art.
// Only start two sheet transfers at once. A user action can promote a
// pending request without starting a duplicate download.
const stageArt=(()=>{
  const cache=new Map(), queue=[], pending=new Map()
  let busy=0, worker, sequence=0
  const originals=new Map(), failures=new Map()
  function stopWorker(){
    worker?.terminate()
    worker=null
    for(const finish of pending.values())finish(null)
    pending.clear()
  }
  function decode(blob){
    if(worker===undefined){
      try{
        worker=new Worker('decode.js')
        worker.onmessage=({data:{id,bitmap}})=>{
          pending.get(id)?.(bitmap)
          pending.delete(id)
        }
        worker.onerror=worker.onmessageerror=stopWorker
      }catch{worker=null}
    }
    if(!worker)return Promise.resolve(null)
    return new Promise(resolve=>{
      const id=++sequence
      // A lost worker must not strand both transfer slots.
      const watchdog=setTimeout(stopWorker,20000)
      const finish=image=>{clearTimeout(watchdog);resolve(image)}
      pending.set(id,finish)
      try{worker.postMessage({id,blob})}
      catch{pending.delete(id);finish(null)}
    })
  }
  // Slow transfers are fine. A stalled one must give back its queue slot.
  async function download(name,priority){
    const control=typeof AbortController==='function'?new AbortController():null
    const wait=30000
    let last=performance.now(),timer
    const stalled=new Promise((_,reject)=>{
      function check(){
        const left=wait-(performance.now()-last)
        if(left>0){timer=setTimeout(check,left);return}
        control?.abort()
        reject(Error('Stalled '+name))
      }
      timer=setTimeout(check,wait)
    })
    async function bytes(){
      const response=await fetch(name,{priority,signal:control?.signal})
      if(!response.ok)throw Error(name)
      last=performance.now()
      if(!response.body?.pipeThrough||typeof TransformStream!=='function')return response.blob()
      // Forward the original chunks without collecting copies or resetting a timer per chunk.
      const progress=new TransformStream({transform(chunk,out){
        if(chunk.byteLength)last=performance.now()
        out.enqueue(chunk)
      }})
      return new Response(response.body.pipeThrough(progress),{headers:response.headers}).blob()
    }
    try{return await Promise.race([bytes(),stalled])}
    finally{clearTimeout(timer)}
  }
  async function read(name,priority){
    let url=name
    try{
      if(location.protocol!=='file:'&&window.createImageBitmap){
        let blob=originals.get(name)
        if(!blob)blob=await download(name,priority)
        // Retain compressed intro sheets for replay after dropping their rasters.
        if(name==='wings.webp'||name==='entrances.webp')originals.set(name,blob)
        const bitmap=await decode(blob)
        if(bitmap)return bitmap
        url=URL.createObjectURL(blob)
      }
      const image=new Image()
      image.decoding='async'
      image.fetchPriority=priority
      image.src=url
      await image.decode()
      return image
    }finally{
      if(url!==name)URL.revokeObjectURL(url)
    }
  }
  function release(name){
    const job=cache.get(name)
    if(!job)return
    // An intro can be cleared while another sheet is still transferring.
    if(!job.image){job.discard=true;return}
    cache.delete(name)
    job.image.close?.()
  }
  // A frame callback may request the same missing sheet dozens of times
  // per second. Back off on errors and allow immediate recovery on reconnect.
  window.addEventListener('online',()=>failures.clear())
  // Committed gestures take priority over speculative late idle sheets.
  // Already-running transfers still complete and remain available.
  let held=false
  function hold(value){held=value;if(!held)pump()}
  function pump(){
    queue.sort((a,b)=>a.rank-b.rank)
    while(busy<2&&queue.length&&(!held||queue[0].rank<3)){
      const job=queue.shift()
      busy++
      const priority=job.rank<2?'high':job.rank>3?'low':'auto'
      read(job.name,priority).then(image=>{
        failures.delete(job.name)
        if(job.discard){
          cache.delete(job.name)
          job.finish(null)
          image.close?.()
          return
        }
        job.image=image
        job.finish(image)
      },()=>{
        cache.delete(job.name)
        originals.delete(job.name)
        const delay=Math.min(30000,(failures.get(job.name)?.delay||500)*2)
        failures.set(job.name,{delay,until:performance.now()+delay})
        job.finish(null)
      }).finally(()=>{busy--;pump()})
    }
  }
  function load(name,rank=1){
    let job=cache.get(name)
    if(!job){
      const last=failures.get(name)
      if(last&&performance.now()<last.until)return Promise.resolve(null)
      job={name,rank}
      job.ready=new Promise(resolve=>{job.finish=resolve})
      cache.set(name,job)
      queue.push(job)
    }else{
      // A replay can reclaim an unfinished request.
      job.discard=false
      job.rank=Math.min(job.rank,rank)
    }
    pump()
    return job.ready
  }
  const get=name=>cache.get(name)?.image
  const row=(part,group)=>part+'-day-'+group+'.webp'
  const order=['groom','desk']
  function pair(group,rank){
    return Promise.all(order.map(name=>load(row(name,group),rank)))
      .then(images=>images.every(Boolean))
  }
  // First use in the idle take, in seconds. Later desk poses reuse early
  // runs, so every preceding row must stay accessible across seeks.
  async function ahead(){
    // Do not start later rows while the 2.83 / 2.92 s pair is still in flight.
    if(!await pair(1,2))return
    await load(row('groom',2),3) // 8.25
    // Keep the 23.33 s desk sheet out of the way of the cat's much
    // earlier 14.75 s cue, even if both transfer slots become free.
    const cat=load(row('groom',3),4)
    const desk=load(row('desk',2),5) // 16.17
    const last=cat.then(()=>load(row('desk',3),6))
    return Promise.all([cat,desk,last])
  }
  function rate(){
    const files=performance.getEntriesByType('resource').filter(e=>
      /\/(square|wings|entrances)\.webp$|\/curtain-up\.mp4$/.test(e.name)&&e.transferSize>0)
    if(files.length<2)return 0
    return files.reduce((n,e)=>n+e.transferSize,0)/
      Math.max(1,Math.max(...files.map(e=>e.responseEnd))-Math.min(...files.map(e=>e.startTime)))
  }
  function plateRate(){
    const plate=performance.getEntriesByName(new URL('square.webp',location.href).href)[0]
    return plate?.transferSize/Math.max(1,plate?.duration)||0
  }
  return {load,get,row,pair,ahead,rate,hold,plateRate,release,decode}
})()
