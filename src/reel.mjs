// One Firestore document per walkthrough, fetched only on the detail page.
const limit = 900000
const seconds = 15
const smaller = 'Try a shorter MP4 or WebM under 900 KB and 15 seconds.'
export async function prepareReel(file, progress) {
  if (!file || file.size === 0 || file.size > 100000000) throw Error('Select a video up to 100 MB.')
  const video = document.createElement('video')
  video.playsInline = true
  video.muted = true
  video.preload = 'auto'
  const url = URL.createObjectURL(file)
  let stream, recorder, timer, frame
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error('Video took too long to open. ' + smaller)), 10000)
      video.onerror = () => reject(Error('This browser could not read the video. ' + smaller))
      video.onloadeddata = resolve
      video.src = url
    })
    clearTimeout(timer)
    if (!video.videoWidth || !video.videoHeight || !video.duration)
      throw Error('Choose a playable video.')
    if (
      ['video/mp4', 'video/webm'].includes(file.type) &&
      file.size <= limit &&
      video.duration <= seconds
    )
      return file
    const canvas = document.createElement('canvas')
    if (!window.MediaRecorder || !canvas.captureStream) throw Error(smaller)
    const type = ['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp8', 'video/mp4'].find((t) =>
      MediaRecorder.isTypeSupported(t),
    )
    if (!type) throw Error(smaller)
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
    canvas.width = Math.max(2, Math.round((video.videoWidth * scale) / 2) * 2)
    canvas.height = Math.max(2, Math.round((video.videoHeight * scale) / 2) * 2)
    const ctx = canvas.getContext('2d', { alpha: false })
    const paint = () => ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
    paint()
    stream = canvas.captureStream(20)
    recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 330000 })
    const parts = []
    const duration = Math.min(video.duration, seconds)
    progress('Preparing your silent walkthrough… Keep this tab open.')
    await new Promise((resolve, reject) => {
      const stop = () => {
        if (recorder.state === 'recording') recorder.stop()
      }
      const fail = () => reject(Error('Couldn’t compress this clip. ' + smaller))
      recorder.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data)
      }
      recorder.onerror = video.onerror = fail
      recorder.onstop = resolve
      video.onended = stop
      timer = setTimeout(fail, 26000)
      recorder.start()
      video
        .play()
        .then(() => {
          let last = -1
          function draw() {
            if (recorder.state !== 'recording') return
            paint()
            const n = Math.min(99, Math.floor((video.currentTime / duration) * 100))
            if (n !== last) progress('Preparing walkthrough · ' + n + '%')
            last = n
            if (video.currentTime >= duration) stop()
            else frame = requestAnimationFrame(draw)
          }
          draw()
        })
        .catch(fail)
    })
    const blob = new Blob(parts, { type: type.split(';')[0] })
    if (!blob.size || blob.size > limit)
      throw Error('The compressed video is too large. ' + smaller)
    return blob
  } catch (e) {
    throw e.constructor === Error ? e : Error(smaller)
  } finally {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    if (recorder?.state === 'recording') recorder.stop()
    stream?.getTracks().forEach((t) => t.stop())
    video.pause()
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}
