# VyaparDwar

**Media upgrade, Step 4** · Start with [MEDIA-SETUP.md](MEDIA-SETUP.md) for automatic 720p video conversion, JPEG thumbnails, safe original deletion, local MinIO and the R2 checklist. Use npm run emulators:media and npm run start:media for the new flow. The original hosting commands below use live Firebase. Skip them for this test.

**Start with START-HERE.txt** for the Mac instructions. This React site is configured for the [VyaparDwar Firebase console](https://console.firebase.google.com/project/vyapardwar-fc3ab/overview) on Spark. The project uses email/password sign-in and the default Cloud Firestore database in Mumbai. The new marketplace rules and index exemptions must be applied to enable the added features. Compare them with any intervening live changes, then use `npm run setup:marketplace` and confirm with `CONFIGURE`. This does not publish the frontend. There is no setup fee to run this version within the free quotas.

After database setup, run `npm ci` and `npm start` to build and run locally. The generated build in `dist` contains the public Firebase web identifiers. It uses the live database and sends real account emails. The repository contains no customer records, private keys or administrative credentials. Publish only the contents of `dist` when using a static host. The source, test fixtures and local emulator build belong outside the public directory.

## Account and listing features

- A buyer or seller registers with a full name, email, Indian mobile number, password confirmation and acceptance of the terms. One email has one role. Passwords are handled by Firebase Authentication. Firestore holds private profile data, the account role, creation time, terms version and consent time.
- Verify email, resend verification, sign in, sign out, restore sessions, edit a profile and request a password reset. If authentication succeeds but profile creation is interrupted, log in to complete the missing profile.
- Sellers choose a shop type or enter their own under Other. They can upload an optional walkthrough, a private portrait and up to three shop images, save drafts, submit a business, pause, resume, edit, mark sold or delete. Edits require a new review. The maximum asking price is ₹35,00,000.
- Approved businesses appear in search and category filters. Signed-in members can save businesses. Buyers with verified email addresses can reveal the contact details on active listings. The call link starts the dialler and WhatsApp opens a draft for the buyer to send.
- Reviewer privileges come from a separate admins document managed through the Firebase console. The browser cannot grant these privileges. An administrator can review pending listings, approve, request changes or remove them.

## Marketplace details

- Opening a listing shows a short video alongside the photo stack. Tap the stack and swipe through the album or use the arrows. The clip starts muted and respects reduced-motion preferences. Photos remain available if the browser cannot play a video.
- Common choices are provided for floor area, rent, revenue, stock value, handover support, sale reason and outstanding loan. Select Enter exact value for custom figures. Monthly profit is annual revenue divided by twelve, less rent and expenses. ROI uses unrounded annual profit. Outstanding principal and stock are shown separately. Older listings retain their original sales figures.
- The Brokers tab searches approved applicants by name, city, area or PIN. A verified member can submit one broker profile and consent to a public phone number. Editing returns it to review. Other reviewers can approve, return or feature a profile. There is no paid ranking, referral credit or checkout. Invite a friend opens the share menu or copies a registration link.
- The support form uses the verified account email and one open message per account. New submissions replace the current message. Reviewers open their mail client to reply, then mark the request resolved. Public support numbers and third-party endorsements have not been added.

## Email verification and password recovery

The sender name is VyaparDwar. Firebase hosts the email action pages under vyapardwar-fc3ab.firebaseapp.com. They work independently of the frontend. The Firebase project enforces a minimum of ten characters, and the site accepts up to 128 for new passwords. The registered buyer or seller can request a reset without signing in. The app intentionally shows the same response for unknown emails.

The stable Vercel domain, the two Firebase site domains and localhost are authorized for return links. If a protected preview uses a different address, the email opens on the standard Firebase action page. Return to the original tab after using the link. To add a permanent custom domain, authorize the exact hostname in Authentication → Settings → Authorized domains and add it to the official hosts in src/backend.mjs. For a missing email, check spam, the sender, the Authentication user record, Firebase usage limits and the selected project. No Gmail password or SMTP provider is needed.

## Free usage and data

One document fetched from Firestore normally counts as one read. Loading four recent businesses means four listing reads. Loading those cards 100 times means about 400 reads for the cards alone. The account, bookmarks, contact details and rule checks may incur more reads. Empty queries have a minimum charge of one read. The Spark quotas include 50,000 document reads and 20,000 writes per day, plus 1 GiB of stored Firestore data. Firebase Authentication lists daily limits of 1,000 email verifications and 150 password reset emails on Spark. Anti-abuse limits also apply. See the official references below for updates.

The 1 GiB is shared by documents and indexes. A profile including its index entries using 2 KiB would allow about 524,000 profiles if those were the only records. This is an estimate. Photos and other documents reduce the real capacity. Three compressed photos plus a cover can take roughly 600 KB per listing. With a 900 KB walkthrough and 32 KB portrait, a fully loaded listing can exceed 1.5 MB across several documents. This is suitable for a small catalogue only. Video is a separate binary document with indexing disabled for its data field. For example, 1,000 opens of 900 KB clips alone transfer about 900 MB. Spark allows 10 GiB outbound per month. Avoid full-length videos on this plan. The app uses no Cloud Storage bucket. See the [Firebase Storage requirements](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024). Monitor storage, reads and bandwidth in the Firebase console. Exceeding free capacity can interrupt service. Billing has not been enabled.

## Publishing options

- Run `npm run launch` for the optional Firebase Hosting deployment. It asks before publishing. It will never upload your Firestore rules, change Vercel or grant a reviewer role. Use the project owner account in the Firebase CLI. If another Google account is already signed in to the CLI, use `npx --yes firebase-tools@15.8.0 login:add` and then `npx --yes firebase-tools@15.8.0 login:use YOUR_BUSINESS_EMAIL` before launching.
- To keep the existing Vercel address, deploy the source on a separate branch first. Use the Other framework, Node.js 22 or 24, `npm run build` and output directory `dist`. The included vercel.json supplies the build command and output directory. Check the current hosting plan's commercial use conditions before launching.
- The default build needs no extra environment variables. A local firebase.web.json or FIREBASE_WEB_CONFIG overrides the supplied web settings for separate testing. Use a public Firebase web app config only. Keep private credentials and service account files out of both the source and build. See [Firebase web keys](https://firebase.google.com/docs/projects/api-keys).

## Operating the site

| Data | Visibility |
| --- | --- |
| users/{uid} and saved subcollection | Only that user through the app |
| admins/{uid} | The user can check their own grant. Only a project administrator can manage grants |
| listings/{id}, albums/{id} and reels/{id} | Active entries are public. Owners see their own. Reviewers can see submitted records |
| brokers/{uid} | Approved entries are public. The applicant and reviewers can also see pending and returned entries |
| support/{uid} | Verified members submit their own request. Reviewers read and resolve it |
| contacts/{id} including seller portrait | Owner, authorised reviewers after submission, and email-verified buyers while active |

Firestore administrators can also access the underlying records. Grant console access carefully. To remove an account, the operator should remove its listings, related contacts, albums, reels, broker card, support request and saved documents, then the private profile, admin grant if present and the Authentication user. Deleting an Authentication account alone does not clean up Firestore.

- Phone numbers are validated and saved as +91 numbers. SMS OTP, automated ownership checks, ID document collection and payments are off. Verify ownership and contact information independently. Do not accept sensitive documents through listing photos.
- The terms and privacy text describe this implementation. Before accepting real customers, add your operator identity, support address, deletion contact and retention policy and review the text for your business. Translations of some new instructions and errors fall back to English.
- The app compresses photos to JPEG in the browser. The cover and photo album use Firestore, with no billable Storage bucket required. This suits a small catalogue. The homepage queries four recent listings and up to three featured brokers. The full album and reel load on the detail page or when editing or reviewing a listing. Saved requests just the bookmarked listings. Browse currently loads all active summaries, so add pagination as the catalogue grows.
- Monitor Firebase usage. Test with your own inbox before announcing the site. Consider Firebase App Check, abuse monitoring, backups and a separate staging project before wider promotion. Use a dedicated Firebase project so these rules do not replace rules for another app.

## Development and repeatable checks

Use Node.js 22.12 or newer. Run `npm ci` and `npm test`. Run `npm run build` to create dist, or `npm start` to serve the connected site at http://localhost:4173. Once built, you can also serve the production build directly with `node serve.mjs`. The optional `npm run test:connection` only reads from the supplied live project. It checks the listing queries, denial of a private profile read and the password minimum. It does not create an account, write data or send email.

For isolated tests, use Java 21 and run the commands below in separate terminals in this folder. The local test build runs only on 127.0.0.1, uses a separate output folder and does not send external emails.

~~~sh
npm run emulators
~~~

~~~sh
npm run start:local
~~~

Once both are ready, use a third terminal. The browser checks use Python 3 with Playwright and Chromium.

~~~sh
npm run test:access
brew install ffmpeg
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/browser.py
~~~

Install FFmpeg with VP8 support for the browser tests. The video test creates temporary synthetic clips in memory. The access tests expect permission errors for forbidden operations. The final summary counts them. The browser tests use synthetic accounts, local email action links and a separate reviewer. Restarting these emulators clears test data.

## Official references

- [Firebase email limits and SMS billing](https://firebase.google.com/docs/auth/limits)
- [How Firestore counts reads](https://firebase.google.com/docs/firestore/pricing)
- [Firestore quotas](https://firebase.google.com/docs/firestore/quotas)
- [Hosting usage](https://firebase.google.com/docs/hosting/usage-quotas-pricing)
- [Firebase email actions](https://firebase.google.com/docs/auth/custom-email-handler)
- [Vercel fair use](https://vercel.com/pricing)
