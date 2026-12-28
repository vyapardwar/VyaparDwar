# VyaparDwar · Stage 1

This is an offline, clickable design review for a small business marketplace in India. The eight businesses, all sales figures and the shop photographs are illustrative. The shop handover scene and sample photos were generated for this prototype. Use only fictional information while testing.

## Open on your Mac

1. Double-click the ZIP in Finder to unpack it.
2. Open the VyaparDwar folder.
3. Double-click index.html to open it in Chrome or Safari. Keep the assets folder beside it.

If you have the separate VyaparDwar-Preview.html download, simply double-click that file. It includes the designs, pictures, fonts and example interactions in one file.

## Try these checks

| Where to go | What to try | What you should see |
| --- | --- | --- |
| Home | Select For sellers | The three steps switch to the seller process. |
| English menu | Choose हिन्दी or another language | The main controls change. Choose English to switch back. |
| Buy a business → All businesses | Set City to Pune and apply filters | The café and tuition centre appear. On a phone, open Filters first. |
| Homepage → Unisex salon | Read the estimated financial figures | ₹20,000 monthly profit and 80% annual ROI. |
| A listing | Select the heart and open Saved | The business is kept for this visit. |
| A listing → Log in to contact seller | Choose Preview contact options, then WhatsApp | The sample message opens without sending anything. |
| Sell your business → Register as seller | Choose Preview verification and select a document | Simulated attachment states, with no upload. |
| Sell your business → Preview listing form | Click Use example. Continue twice. | Step 3 calculates profit and annual ROI. |
| Asking price | Try 3500001, then 3500000 | The first price is rejected and the second accepted. |
| Review | Submit the example, then open Admin preview | A local review queue includes your entry. Approve it to see the result under Buy a business. |
| My listings | Pause, resume, edit, save a draft, mark sold or delete | Changes affect local examples only. |
| Browser refresh | Reload the page | Sample changes and the preview profile are cleared. |

## What is simulated

- There are no account services, live verification, private records, photo uploads, outbound calls, payments, database or online deployment. Preview profiles and the admin link let you explore layouts. They provide no security or permissions. Do not publish this version or enter real personal information.
- The preview keeps changes in memory. Only the preferred language may be saved on the device. Some browsers restrict this when opening a file directly.
- English is the default. The language selector has 11 options. Home, categories and core labels are translated. Examples, some form hints, review controls, error messages and information pages remain in English. Native-language review is still needed before launch.
- The budget limit is ₹35,00,000. The local form accepts positive whole rupee values. Monthly profit equals sales minus rent and other expenses. Annual ROI equals monthly profit times 12 divided by the asking price times 100. These are estimates from the seller's figures.
- The homepage photo is static and has a separate mobile crop. The motion pass is planned for Stage 6. Production login and server-side privacy controls are the next stage. Payments remain off.

## Optional developer instructions

The ready-to-open version requires no installation. To change the source, use Node.js 22 or later and open a terminal in this folder.

```sh
npm ci
npm run build
npm test
npm start
```

Open http://127.0.0.1:4173 in a browser. Press Control+C to stop the local server. Run npm run build after editing. To also regenerate the separate standalone HTML file, run the command below.

```sh
node build.mjs --portable
```

| File | Contents |
| --- | --- |
| src/main.jsx | Homepage, navigation and preview state |
| src/buyer.jsx | Categories, filters, details and contact preview |
| src/seller.jsx | Five-step form and sample management screens |
| src/account.jsx | Account, verification and help screens |
| src/ui.jsx | Reusable visual components |
| src/model.mjs | Sample data, locations, filters, price rules and calculations |
| src/language.mjs | Language choices and translations |
| src/style.css | Responsive colours, type and layout rules |
| build.mjs | Bundles React and Tailwind CSS with the local assets |
| tests/model.test.mjs | Automated model checks |
| assets/OFL.txt and assets/notices.txt | Font and package licences |

The design package uses React with Tailwind utilities and custom CSS. The backend framework and hosting will be introduced separately. Never use preview state to authorise a real action.
