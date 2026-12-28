// The opening, idle, light switch and replay share the same decoded art.
// Only start two sheet transfers at once. A user action can promote a
// pending request without starting a duplicate download.
const stageArt=(()=>{
  const cache=new Map(), queue=[], pending=new Map()
  let busy=0, worker, sequence=0
  function decode(blob){
    if(worker===undefined){
      try{
        worker=new Worker('decode.js')
        worker.onmessage=({data:{id,bitmap}})=>{
          pending.get(id)?.(bitmap)
          pending.delete(id)
        }
        worker.onerror=()=>{
          worker.terminate()
          worker=null
          for(const finish of pending.values())finish(null)
          pending.clear()
        }
      }catch{worker=null}
    }
    if(!worker)return Promise.resolve(null)
    return new Promise(resolve=>{
      const id=++sequence
      pending.set(id,resolve)
      try{worker.postMessage({id,blob})}
      catch{pending.delete(id);resolve(null)}
    })
  }
  async function read(name,priority){
    let url=name
    try{
      if(location.protocol!=='file:'&&window.createImageBitmap){
        const response=await fetch(name,{priority})
        if(!response.ok)throw Error(name)
        const blob=await response.blob()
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
  function pump(){
    queue.sort((a,b)=>a.rank-b.rank)
    while(busy<2&&queue.length){
      const job=queue.shift()
      busy++
      const priority=job.rank<2?'high':job.rank>3?'low':'auto'
      read(job.name,priority).then(image=>{
        job.image=image
        job.finish(image)
      },()=>{
        cache.delete(job.name)
        job.finish(null)
      }).finally(()=>{busy--;pump()})
    }
  }
  function load(name,rank=1){
    let job=cache.get(name)
    if(!job){
      job={name,rank}
      job.ready=new Promise(resolve=>{job.finish=resolve})
      cache.set(name,job)
      queue.push(job)
    }else job.rank=Math.min(job.rank,rank)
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
    for(const [part,group,rank] of [
      ['groom',2,3],['groom',3,4], // 8.25, 14.75
      ['desk',2,5],['desk',3,6]    // 16.17, 23.33
    ])load(row(part,group),rank)
  }
  function rate(){
    const files=performance.getEntriesByType('resource').filter(e=>
      /\/(square|wings|entrances)\.webp$|\/curtain-up\.mp4$/.test(e.name)&&e.transferSize>0)
    if(files.length<2)return 0
    return files.reduce((n,e)=>n+e.transferSize,0)/
      Math.max(1,Math.max(...files.map(e=>e.responseEnd))-Math.min(...files.map(e=>e.startTime)))
  }
  return {load,get,row,pair,ahead,rate}
})()
