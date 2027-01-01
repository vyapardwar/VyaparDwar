import { bucketCors } from './media-config.mjs'

try {
  const origins = process.argv.slice(2)
  if (origins.some((s) => !s.startsWith('https://'))) throw Error('Provide HTTPS origins only.')
  console.log(JSON.stringify(bucketCors(origins), null, 2))
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
