// Decode lossless WebP away from the animation clock. Transfer the original
// raster, without resizing or changing alpha. One worker bounds peak memory.
self.onmessage=async ({data:{id,blob}})=>{
  try{
    const bitmap=await createImageBitmap(blob)
    self.postMessage({id,bitmap},[bitmap])
  }catch{
    self.postMessage({id})
  }
}
