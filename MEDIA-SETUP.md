# VyaparDwar · Local uploads with MinIO

## Step 4 · Process videos automatically

Use the local media mode below. Cloudflare and a live Firebase account are unnecessary. Existing hosted builds and older listings keep their previous media flow. Create a new test listing for these checks.

- Up to eight JPEG, PNG or WebP shop photos, 10 MB each. The first is the cover. A seller portrait is separate and remains private under the existing contact rules.
- One optional MP4, MOV or WebM video, up to 5 minutes and 1,000,000,000 bytes. The local server checks the file, type, size and timeline before accepting it. Keep your own recordings. The worker deletes the uploaded original from storage after successful processing.
- The browser sends data directly to private MinIO. Large videos use up to three simultaneous 16 MiB parts, starting at 64 MiB. Two automatic retries are followed by a manual Retry upload button. Keep the tab open to reuse successful parts.
- The worker creates a faststart MP4 with H.264 video, AAC sound when present and a JPEG thumbnail. Landscape video fits within 1280 × 720 and portrait within 720 × 1280. Smaller videos retain their resolution, rounded down to even dimensions. Output size varies. A very small input can grow.
- Shop photos become metadata-free JPEGs. The owner and authorized reviewers can preview the private original during processing. Only a ready video on an active listing gets a buyer playback link. Until then the photo gallery remains available on approved listings.

### 1. Prepare the Mac

- Start Docker Desktop with Docker Compose v2. Use a current Docker installation with BuildKit.
- Use Node.js 22.12 or newer, Java 21 for the Firestore emulator and FFmpeg 7 or newer with libx264, AAC and FFprobe for validation and processing. Check with `node --version`, `java -version`, `ffmpeg -version` and `docker compose version`.
- Extract the ZIP into a fresh folder. Open Terminal, type `cd` and a space, drag in the folder containing package.json, then press Return.
- Close any previous local VyaparDwar servers first. Ports 9000, 9099, 8080, 4180 and 4173 should be available.

### 2. Start temporary storage and run the checks

~~~sh
npm ci
npm run media:init
npm run media:check -- --settings
npm run media:up
npm test
npm run test:storage
npm run test:media
~~~

The first run downloads dependencies, a pinned MinIO Community source release, build tools and Firebase emulators. Allow several minutes and several GB of free disk space. MinIO builds in Docker and stores data in a project-specific volume. Its API binds to the Mac's loopback address. The console is disabled. This archived Community release is only for isolated development. Do not expose it to the Internet.

| Check | What success looks like |
| --- | --- |
| media:init | Creates server/.env with random local keys and leaves existing files untouched |
| media:check | Checks the settings, local CORS template, 720p H.264 + AAC, faststart and thumbnail |
| media:up | Prints “Private local MinIO bucket ready” |
| npm test | 13 tests pass |
| test:storage | Signed upload and download, rejected metadata mismatch, CORS, multipart retry, range response, abort and cleanup all pass |
| test:media | Starts disposable emulators and tests seller permissions, uploads, compression, thumbnail integrity, cleanup and recovery. Intentional storage errors exercise retry handling. Look for PASS lines and a successful exit. |

The storage and API checks use disposable test data. This environment verified Compose configuration and ran the pinned MinIO release directly with a loopback-only network discovery adjustment. Docker was unavailable here. The included Dockerfile uses the original source. Run media:up on the Mac to check the actual Docker startup.

### 3. Test a video on your Mac

1. After the tests finish, run `npm run emulators:media` in Terminal 1. The first start may warn that there is no saved emulator data yet. Wait for all emulators to be ready.
2. Open Terminal 2 in the same folder and run `npm run start:media`. Check for “Local video worker started.” Keep both terminals running and visit **http://127.0.0.1:4173**. Avoid npm start and deployment commands during local testing because those use real services.
3. Register a disposable seller, open the verification URL printed by Terminal 1, then return and confirm verification. Use fictional contact details for local testing.
4. Select a shop type and upload a video longer than 15 seconds, ideally a short 1080p recording with audio. Wait for **Video processing…** or **Video ready**. Uploads attach to the private draft automatically. Enter a listing title and add photos. Use **Save draft** for the other details. You can leave the page after upload while the local services keep running.
5. Return to My listings → Edit. Once **Video ready** appears, check the thumbnail. Play the clip, turn on sound and seek to the end. The private original can be hard to preview if the browser does not support its format. After conversion the player switches to the MP4 automatically.
6. Try a portrait or silent recording. Try a 301-second video and a ninth photo. Both invalid uploads should fail. A failed upload leaves the previous saved clip in place. A successfully uploaded replacement supersedes the old clip even if conversion still needs a retry.
7. If processing fails after three attempts, the owner can choose **Retry processing** without uploading again. Check available disk space and run `npm run media:check -- --settings` first. To change the video on an active listing, save it as a draft and reopen it. It must go through review again.

### How the worker protects the original

1. The upload API first validates the original and saves its private object key in the Firestore emulator. A queue entry is part of the same server-only session record. The API responds without waiting for compression. A separate Node process handles one conversion at a time.
2. A transaction gives one worker a 30-minute lease. Each attempt gets unique MP4 and JPEG keys with cleanup scheduled in advance. The worker uses a private temporary directory, streams files to disk, limits FFmpeg threads and runtime, and cleans up when the job exits normally or reports an error. A hard kill can leave temporary files on disk.
3. The worker verifies codec, dimensions, duration, faststart, full MP4 decoding and thumbnail dimensions. It streams both files to the bucket and compares the stored bytes with the local files using SHA-256. Firestore stores keys, status, duration and job bookkeeping. Video and thumbnail bytes stay in object storage.
4. A transaction checks the listing, owner, current clip and lease again. It saves both new keys and the ready status, cancels output cleanup, and schedules original deletion atomically. Removal runs immediately after the job, with retries by the cleanup sweep if storage is unavailable. A failed encode or mismatched read-back keeps the original. A replaced or deleted clip cannot be restored by a late worker.
5. The worker tries again after at least 15 and 30 seconds. After an abrupt exit, restart the local services. Work can resume when the lease expires if the emulator still has the record. The one-minute cleanup sweep handles expired uploads and orphaned outputs. Idle workers check for missed jobs every 15 seconds and get an immediate signal when the API queues a clip.

**Using Step 3 drafts** · Back up your local records and original recordings first. Stop the previous app and export the emulators. Keep the same private server/.env, .media-data and MinIO volume together. The worker indexes existing uploaded clips in that emulator automatically. The same deletion policy applies to those originals. For an isolated test use a fresh directory with a new MINIO_BUCKET in server/.env before starting storage. Avoid sharing an emulator export between MinIO and R2.

### 4. Optional browser tests

Install Playwright as described in README.md. With the local app and emulators running and STORAGE_PROVIDER=minio, use a third Terminal.

~~~sh
VD_MEDIA=1 python3 tests/browser.py
python3 tests/uploads.py
python3 tests/uploads.py --gigabyte
~~~

The first covers signup, review, approval, mobile playback, gallery, privacy and listing changes. The shorter transfer test uses 72 MB. The last creates a synthetic five-minute MP4 padded with a standard free-space box to exactly 1,000,000,000 bytes. It uploads 60 parts, interrupts part 2, checks cancellation and retry, saves and reopens the draft, verifies the processed clip, seeks near the end and tests removal. Allow several GB of temporary free space. No customer media is needed.

**Optional interruption test on macOS or Linux** · Stop the regular app and export the emulators first. Use an empty disposable database, private local MinIO and three terminals. The test starts its own workers, interrupts their FFmpeg processes three times, verifies the original after each interruption and retries with the seller button. Allow a few minutes.

| Terminal | Command |
| --- | --- |
| 1 | `npm run emulators` |
| 2 | `MEDIA_WORKER=off npm run start:media` |
| 3 | `python3 tests/recovery.py` |

Stop these test services before resuming the regular two-terminal setup. The normal launch starts the worker automatically.

### 5. Stop, restart and troubleshoot

Stop Terminal 2 with Control+C. Then stop Terminal 1 with Control+C and **wait for Export complete**. The local test accounts and Firestore records are written to the private .media-data folder. Run `npm run media:down` to stop MinIO while keeping its named Docker volume. To restart later run media:up, emulators:media and start:media again from the same project folder. Keep the same private settings. A forced shutdown can lose emulator changes since the last export. Do not publish .media-data, server/.env or the Docker volume.

For a disposable reset only, `docker compose --env-file server/.env down --volumes` erases the local MinIO volume. Existing drafts referencing it will lose access to their files. Avoid deleting the volume if you want to keep test uploads.

- If a port is busy, close the old service. For a 9000 conflict change MINIO_PORT in server/.env to 9010 and restart the storage and website.
- If the Docker build fails, check Docker Desktop is running, available disk space and access to GitHub and the Go module proxy. Check Compose with `docker compose --env-file server/.env config --quiet`. Avoid sharing full config output because Docker can display credentials.
- If you have an old settings file, keep a private backup and use a fresh extracted folder. The setup command never overwrites credentials.

## Which files do what

| Files | Responsibility |
| --- | --- |
| compose.yaml, server/minio/Dockerfile | Local MinIO process, isolated volume, loopback port and allowed origins |
| server/media.env.example, server/init-local.mjs | Template and secure generation of the private server/.env |
| server/media-config.mjs, server/storage.mjs, server/prepare-local.mjs | Provider selection, limits, S3 presigning, multipart operations and private local bucket creation |
| server/api.mjs, server/auth.mjs, server/listings.mjs | Emulator-only API, verified seller identity, private drafts and transactional capacity checks |
| server/uploads.mjs | Multipart authorization, ordered completion, verified asset keys, signed reads and scheduled cleanup |
| server/worker.mjs, server/dev.mjs | Run the separate background process, wake it on uploads and stop it with the app |
| server/video-jobs.mjs | Session queue, startup indexing, exclusive claims, retry schedule, final transaction and garbage collection requests |
| server/transcode.mjs | Download the source, run FFmpeg, decode the result, generate the poster and verify both stored outputs |
| server/inspect.mjs | Actual byte checks, file decoding, video duration and metadata-free photos |
| src/uploads.mjs, src/upload-fields.jsx, src/style.css | Browser uploads, retries, progress, preview, cancel, replacement and photo controls |
| src/media.jsx, src/ui.jsx | Live processing status, private preview, generated poster and approved gallery playback |
| firestore.rules | Protects private sessions, server-owned media references and listing version fields |
| server/dev.mjs, build.mjs, src/backend.mjs, src/seller.jsx | Local browser integration and local-only connection policy |
| server/check-media.mjs, server/print-cors.mjs, server/r2-cors.test.json | Offline checks and Cloudflare CORS settings |
| package.json, package-lock.json | Commands and pinned SDK dependencies |
| tests/media-config.test.mjs, tests/storage.mjs, tests/media-api.mjs, tests/browser.py, tests/uploads.py | Unit, storage, Firebase and browser tests |
| tests/worker.mjs, tests/recovery.py | Conversion, corrupt outputs, interrupted encoding, retries, in-flight deletion and replacement |

The local API checks a Firebase ID token, seller verification, draft ownership and listing status. Only the server chooses object keys. POST routes under /v1/listings/{id}/ handle reservations, signing, completion, cancellation, removal, processing retry and private reads. GET /v1/listings/{id}/video returns a processing state or short-lived playback links for an active listing. A request ID makes reservation retries idempotent. The server checks actual part sizes, order and ETags before joining them.

Single-file upload links expire after five minutes. Unfinished reservations expire after an hour and the server checks for abandoned transfers every minute while running. Finalized photos are stored under ready/ and private video originals under originals/. A staging URL cannot overwrite a committed asset. Firestore contains references and status for shop media, plus private upload bookkeeping. Signed read links expire after 30 minutes. Reopen the listing for fresh links. A listing visibility change blocks new public photo and video links immediately. Already-issued links can remain usable until expiry.

## Switch to Cloudflare R2 later

This is optional. Leave STORAGE_PROVIDER=minio for all local commands above. There is no automatic fallback to cloud storage. The two providers have separate credentials. Files are not migrated by switching the setting.

1. In the [Cloudflare dashboard](https://dash.cloudflare.com/) choose the business account, then R2 Object Storage. Check current pricing before accepting subscription checkout. Use the **Standard** storage class and default jurisdiction. Leave Firebase billing as it is.
2. Create an empty **private** bucket named `vyapardwar-media-test`. The local tests require the suffix `-test`. Keep public access and r2.dev disabled. Use a separate private production bucket later.
3. In the test bucket's Settings, add the entire array from `server/r2-cors.test.json` to the CORS policy. It allows PUT, GET and HEAD from the two local origins at port 4173. It allows Content-Type and Range and exposes ETag, Content-Length, Content-Range and Accept-Ranges. CORS lets a browser read responses. The server still enforces authorization. Generate a separate production policy with `npm run --silent media:cors -- https://vyapardwar.vercel.app` using the actual deployed origin. Omit any trailing slash.
4. Use Manage R2 API tokens to create an **Object Read & Write** token scoped to only the test bucket. Save the Access Key ID and Secret Access Key privately. No global Cloudflare API key is needed.
5. In the test bucket, configure a lifecycle rule to abort incomplete multipart uploads after one day, or retain the seven-day default. This rule cannot clean up completed but abandoned objects. Only use temporary expiry on incoming/. Never apply it to ready/ or originals/.
6. Stop local services. Use a separate extracted project directory and fresh emulators so local MinIO jobs cannot operate on R2. Run `open -e server/.env` on the Mac. Fill in the four R2 fields and change STORAGE_PROVIDER to r2. Save, then run the explicit cloud test below only when ready.

| Variable | Value |
| --- | --- |
| STORAGE_PROVIDER | minio by default, r2 for the cloud test |
| MINIO_PORT, MINIO_BUCKET | Local API port and local bucket |
| MINIO_ACCESS_KEY, MINIO_SECRET_KEY | Random local-only credentials generated by media:init |
| R2_ACCOUNT_ID | Cloudflare's 32-character account ID |
| R2_BUCKET | vyapardwar-media-test |
| R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY | The test bucket's restricted S3 credentials |
| APP_ORIGINS, MEDIA_API_PORT | Keep the two local website origins and port 4180 for the local walkthrough |
| FIREBASE_PROJECT_ID, FIREBASE_AUTH_EMULATOR_HOST, FIRESTORE_EMULATOR_HOST | Keep the demo project and both loopback emulator addresses for this step |

The adapter derives the endpoint from the chosen provider. MinIO uses the local port and region us-east-1. R2 uses the account's HTTPS S3 endpoint and region auto. Both use path-style addressing. Never send server/.env to GitHub, chat or your static hosting provider. Keep it out of any manually created archive. Presigned URLs confer temporary access and must also stay out of logs.

~~~sh
npm run media:check -- --settings
npm run test:storage:r2
~~~

The first command is offline. The second writes disposable objects under a random incoming/test/ prefix, retries a 16 MiB part, reads a range, aborts unfinished parts and cleans up the test keys. It uses real R2 storage and requests. Check for leftovers if your laptop loses power or connectivity. Return STORAGE_PROVIDER to minio before running local tests again. Never deploy this emulator API. Real deployment will require a server that verifies production Firebase tokens with separate credentials.

## What to retest on R2

| Test | Expected result |
| --- | --- |
| Test token, endpoint, region and privacy | Signed PUT, HEAD, GET and deletion work in the chosen bucket. Unsigned reads and access to unrelated buckets fail. |
| Browser CORS and signed headers | Chrome and mobile Safari can send the exact Content-Type and body length and read ETags. A disallowed origin cannot read responses. Test the real website origin and its content security policy again before launch. |
| Signed URL lifetime | An expired link fails. A newly issued link resumes the same authorized upload. Confirm mismatched file size and type are rejected. |
| Multipart behavior | Test the 64 MiB threshold and a real 1 GB file. Retry a part, reconnect after a dropped network, complete all parts in order and cancel another upload. Verify the final size. |
| Worker and cleanup | On a fresh emulator with the private R2 test bucket, try the two-terminal workflow with a disposable recording. Check source copy, MP4 and JPEG MIME types, verified read-back, safe retries, original removal and both output keys after replacement or deletion. Check abandoned parts actually expire under the R2 lifecycle policy. |
| Buyer access and playback | Test seeking with HTTP 206, poster display, expiring read links, private drafts and revoked visibility for paused or removed listings. |
| Usage | Check actual storage and operation counts, including retries and temporary originals, in Cloudflare before inviting users. |

## Step 5 · Remaining playback and launch checks

The local detail page now uses the generated poster, shows processing and plays approved clips. Before launch, check playback on physical phones, recovery from expired links, gallery navigation, access after removal and listing updates, and the real R2 browser policy. A production worker needs a secure host with isolated storage, CPU and memory quotas, a persistent queue, monitoring and real Firebase authentication. Keep the local emulator API private.

## Costs to watch

- R2 Standard includes 10 GB-month, one million Class A operations and ten million Class B operations monthly. Internet egress is free. For new subscriptions from January 1, 2027, excess storage is USD 0.0185 per GB-month. Extra operations cost USD 4.50 per million Class A and USD 0.36 per million Class B. Check the current price before activating. Upload parts, output verification reads, retries and temporary originals use quota. Daily peak storage counts even if an original is deleted later that day.
- For scale, 100 listings averaging 80 MB of finished media use about 8 GB before temporary files. This is an example. Output size varies with duration, content and encoding settings.
- Firebase Spark retains its usual limits, including 50,000 document reads and 20,000 writes per day. Local emulator reads do not use this quota. Before production, account for the [minimum charge per query](https://firebase.google.com/docs/firestore/pricing), including empty results. One worker checking every 15 seconds would use about 5,760 reads per idle day in live Firestore, plus cleanup, startup scans, status checks and other site activity. Keep per-part progress in the browser. Avoid a Firestore write for every progress event.
- Your Mac can run the API and worker during local tests without hiring a server. Both stop when the Mac sleeps. Always-on production processing, temporary disk and network transfer on a host can cost money. If using Vercel Hobby, check its personal or non-commercial use restriction before opening a commercial marketplace.

[Cloudflare setup](https://developers.cloudflare.com/r2/get-started/) · [Pricing](https://developers.cloudflare.com/r2/pricing/) · [CORS](https://developers.cloudflare.com/r2/buckets/cors/) · [API tokens](https://developers.cloudflare.com/r2/api/tokens/) · [Signed URLs](https://developers.cloudflare.com/r2/api/s3/presigned-urls/) · [Object lifecycle](https://developers.cloudflare.com/r2/buckets/object-lifecycles/) · [Firebase quotas](https://firebase.google.com/docs/firestore/quotas) · [Vercel terms](https://vercel.com/legal/terms)
