// Re-encode selected images in the browser, discarding original metadata.
async function jpeg(source, width, limit) {
  const image = new Image()
  image.src = source
  try {
    await image.decode()
  } catch {
    throw Error('Choose a readable JPEG, PNG or WebP photo.')
  }
  if (image.naturalWidth * image.naturalHeight > 48000000)
    throw Error('Use an image under 48 megapixels.')
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  for (let longest = width; longest >= 140; longest = Math.floor(longest * 0.77)) {
    const ratio = Math.min(1, longest / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio))
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.83, 0.68, 0.52]) {
      const url = canvas.toDataURL('image/jpeg', quality)
      if (url.startsWith('data:image/jpeg;base64,') && url.length <= limit) return url
    }
  }
  throw Error('Unable to compress the photo. Please choose a smaller one.')
}
export async function readPhoto(file) {
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(file.type) || file.size > 8 * 1024 * 1024)
    throw Error('Choose JPEG, PNG or WebP files up to 8 MB each.')
  const url = URL.createObjectURL(file)
  try {
    return await jpeg(url, 1200, 190000)
  } finally {
    URL.revokeObjectURL(url)
  }
}
export const coverPhoto = (src) => (src ? jpeg(src, 420, 32000) : '')
