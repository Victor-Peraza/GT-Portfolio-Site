(() => {
  const stage = document.getElementById('theatre')
  const curtain = document.getElementById('proscenium')
  const button = document.getElementById('part')
  const card = document.getElementById('card')
  if (card.open || new URLSearchParams(location.search).has('signs')) {
    curtain.remove()
    return
  }

  stage.inert = true
  curtain.hidden = false
  let requested = false, opening = false, message
  const fabric = Promise.all([...curtain.querySelectorAll('img')].map(img => img.decode().catch(() => {})))
  const changes = new MutationObserver(check)
  changes.observe(document.documentElement, {attributes:true, attributeFilter:['class']})
  changes.observe(stage, {attributes:true, attributeFilter:['class']})
  window.addEventListener('techsquare:menu', release)

  const held = new Set()
  function pauseHouse() {
    for (const animation of curtain.getAnimations({subtree:true})) {
      if (animation.playState === 'running') {
        held.add(animation)
        animation.pause()
      }
    }
  }
  function onVisibility() {
    if (document.hidden) return pauseHouse()
    for (const animation of held) animation.play()
    held.clear()
    check()
  }
  document.addEventListener('visibilitychange', onVisibility)
  function release() {
    document.removeEventListener('visibilitychange', onVisibility)
    if (!curtain.isConnected) return
    changes.disconnect()
    clearTimeout(message)
    window.removeEventListener('techsquare:menu', release)
    stage.inert = false
    curtain.remove()
    // The button may have been pressed before the deferred player loaded.
    // Clear inert first so a late player can also see the durable open state.
    window.dispatchEvent(new Event('techsquare:enter'))
    if (!card.open) {
      stage.setAttribute('tabindex','-1')
      stage.focus({preventScroll:true})
    }
  }
  function check() {
    if (stage.classList.contains('unavailable')) return release()
    if (requested && !document.hidden && !opening && !document.documentElement.classList.contains('pending-set')) open()
  }
  button.addEventListener('click', () => {
    requested = true
    button.setAttribute('aria-busy','true')
    if (stage.dataset.player) {
      window.dispatchEvent(new Event('techsquare:prime'))
    } else if (stage.dataset.audible !== 'false' && !navigator.connection?.saveData &&
               !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      // Safari requires the very same element to be primed in the gesture.
      const media = document.getElementById('buddy')
      if (!media.hasAttribute('src') && media.canPlayType('audio/mp4; codecs="mp4a.40.2"')) {
        media.src = 'assets/video/04-Idle-Clock.mp4'
        media.muted = false
        media.play().catch(() => {})
        media.pause()
      }
    }
    message = setTimeout(() => {
      if (!opening) button.lastChild.textContent = 'Setting the stage…'
    }, 400)
    check()
  }, {once:true})

  async function open() {
    opening = true
    try {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || !curtain.animate) return
      const fade = document.getElementById('marquee').animate([
        {opacity:1,transform:'scale(1)'},
        {opacity:0,transform:'translateY(-18px) scale(.94)'}
      ], {duration:490,fill:'forwards',easing:'ease-in-out'})
      await fabric
      if (!curtain.isConnected) return
      curtain.classList.add('opening')
      const layers = [fade.finished]
      function move(selector, frames, duration, delay) {
        layers.push(curtain.querySelector(selector).animate(frames, {
          duration, delay, fill:'both', easing:'cubic-bezier(.42,.035,.42,1)'
        }).finished)
      }
      move('#houseFade', [{opacity:1}, {opacity:0}], 1190, 125)
      for (const side of [-1,1]) {
        const pose = (x,scale,skew,offset) => ({
          offset, transform:'translate3d('+side*x+'%,0,0) skewX('+side*skew+'deg) scaleX('+scale+')'
        })
        move(side < 0 ? '.left' : '.right', [
          pose(0,1,0,0), pose(3,.94,-.21,.12), pose(29,.66,-.45,.57), pose(66,.54,0,1)
        ], 1840, side < 0 ? 0 : 35)
      }
      move('.swag', [{transform:'translateY(0)'},{transform:'translateY(-127%)'}], 1420, 165)
      if (document.hidden) pauseHouse()
      await Promise.all(layers)
    } catch (error) {
      if (error.name !== 'AbortError') console.warn(error)
    } finally {
      release()
    }
  }
})()
