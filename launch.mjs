// Separate, explicit actions for database configuration and public website deployment.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { stdin, stdout } from 'node:process'
import { fileURLToPath } from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
function run(command, ...args) {
  const res = spawnSync(command, args, { stdio: 'inherit' })
  if (res.error || res.status !== 0)
    throw Error(command + ' did not complete. Check the output above.')
}
function firebase(...args) {
  run('npx', '--yes', 'firebase-tools@15.8.0', ...args)
}
async function launch() {
  if (Number(process.versions.node.split('.')[0]) < 22)
    throw Error('Install Node.js 22 or 24 first.')
  const id = 'vyapardwar-fc3ab'
  const config = JSON.parse(readFileSync('firebase.client.json', 'utf8'))
  if (
    process.env.FIREBASE_WEB_CONFIG ||
    existsSync('firebase.web.json') ||
    config.projectId !== id ||
    config.authDomain !== id + '.firebaseapp.com' ||
    config.appId !== '1:173866188779:web:e5de32ebdb8df39ad023ae'
  )
    throw Error('Use the supplied client settings without overrides to publish to VyaparDwar.')
  const database = process.argv.includes('--database')
  const word = database ? 'CONFIGURE' : 'PUBLISH'
  if (database) {
    console.log('VyaparDwar • Firestore configuration for ' + id)
    console.log(
      'This replaces the Firestore rules and deploys index settings. Review the current rules in the console first. Cancel if there are unrelated changes. Hosting and billing stay unchanged.',
    )
  } else {
    console.log('VyaparDwar • Firebase Hosting\nPublic website at https://' + id + '.web.app')
    console.log(
      'First apply the marketplace database configuration. This command publishes the website only.',
    )
  }
  const prompt = createInterface({ input: stdin, output: stdout })
  try {
    if (
      (await prompt.question('Type ' + word + ' to continue or press Enter to cancel. ')).trim() !==
      word
    )
      return
  } finally {
    prompt.close()
  }
  run('npm', 'ci', '--no-audit', '--no-fund')
  run('npm', 'test')
  run('npm', 'run', 'test:connection')
  run('npm', 'run', 'build')
  firebase('login')
  if (database) {
    firebase('deploy', '--only', 'firestore:rules,firestore:indexes', '--project', id)
    console.log('The database is configured. Run npm start to try the new site locally.')
    return
  }
  firebase('deploy', '--only', 'hosting', '--project', id)
  console.log(
    'Open the Hosting URL above. See START-HERE.txt to check delivery and add a reviewer.',
  )
}
launch().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
