# Laxmi Handlooms and Sarees — start here

## Run on Windows

1. Extract the whole ZIP into a new folder. Do not run it from inside the ZIP.
2. Install Node.js LTS (Node 22 or newer) if it is not already installed.
3. Stop your previous website server (Ctrl+C in its terminal).
4. Double-click RUN-WINDOWS.bat.
5. Open http://localhost:3000 in your browser. Keep the terminal open.

If dependencies are missing, the launcher runs npm ci (internet required). Image processing uses sharp and its platform-specific prebuilt library. Node.js itself is not included.

Mac/Linux: run `sh start.sh`. Alternatively: open a terminal in backend, run `npm ci` if needed, then `npm start`.

## What is included

- Premium responsive home, catalogue, product, story, contact, bag, order-request and owner pages.
- 25 separate sarees: five each of Chanderi, Linen, Cotton, Maheshwari and Banarasi.
- 75 distinct PNG images: front, back and pallu/border detail for each product.
- Product search, collection filters, sorting, related products and keyboard-accessible galleries.
- Photo thumbnails, previous/next controls and a full-size image dialog.
- Browser-local bag with quantity controls, stock checks, removal and old-ID migration.
- Node/Express APIs, enquiries saved to disk and order requests with server-calculated prices.
- Owner login, product creation/editing, stock/price changes, multiple-photo upload and gallery ordering.

## Configure your own store

Read CONFIGURATION.md. Most branding and presentation settings are in public/store.config.json.
Private settings belong in backend/.env, never inside public files.

## Enable the owner panel

1. Copy backend/.env.example to backend/.env (make sure Windows does not add .txt).
2. Set ADMIN_PASSWORD to your own password of at least 12 characters.
3. Restart the server.
4. Open http://localhost:3000/admin.html and sign in.
5. Choose a product, upload photographs, edit labels/descriptions, arrange them, and Save product.

Use 'Add a product' for a new saree. A unique ID such as chanderi-6 is suggested. Existing IDs cannot be edited accidentally. First gallery image is the catalogue image; second is used for hover preview. Supported uploads: PNG/JPEG/WebP, up to six files per upload, each smaller than 3 MB, up to twelve photos per product. Removing a photo from the gallery does not delete its underlying file.

Owner sessions last two hours and end on server restart or sign-out. Reloading the admin page requires signing in again. No preset admin password is shipped.

## Current release boundaries

This is a functional local boutique/demo and order-enquiry foundation. All generated images, prices, stock and product descriptions are demonstration content. Generated fabric patterns can vary slightly across views. Replace them with photographs and verified specifications of actual inventory before selling.

The order-request page does NOT collect money, confirm a purchase, reserve inventory, or send email/SMS. Requests and enquiries can be reviewed in the owner panel. Shipping, taxes, returns and payment arrangements must be confirmed by the store. A real payment provider, verified payment webhooks, transactional stock reservation, email delivery and business policies remain to be integrated before live ecommerce use.

Records and product edits use JSON files under backend/data, outside the public folder. This persists locally but is not PostgreSQL and is intended for one server process. For production, migrate to a managed database/object storage or deploy with durable disks and backups. All owner uploads currently go to public/images/uploads and must also be preserved when moving hosts.

## Move to another computer

Copy the full extracted WebSite folder, including backend/data and public/images/uploads after you start using the admin panel. Install Node.js and launch as above. Browser-local bags do not move between browsers or hostnames.

## Deployment preparation

This project is an ordinary Node/Express app and does not require a specific hosting provider. Point the host at backend with build command `npm ci` and start command `npm start`. Deploy the whole project so ../public is present. Supply PORT from the host, ADMIN_PASSWORD as a private environment setting, and SITE_ORIGIN as the exact HTTPS public origin. Run one server instance with durable data/uploads or migrate storage first.

For a single host, leave deployment.apiBaseUrl and deployment.assetBaseUrl empty. Split frontend/backend hosting is optional: configure the backend's SITE_ORIGIN to the frontend origin, set apiBaseUrl to the backend origin, and assetBaseUrl to the media origin. Set an explicit HTTPS domain and enable TLS through the hosting provider. Nothing has been publicly deployed by this ZIP delivery.

## Verification

Run `npm test` inside backend. The included integration suite checks products, assets, APIs, validation, protected owner actions and persistence using temporary test data. HTML structure and JavaScript syntax were also checked. Browser visual QA was unavailable in the build environment; test the extracted site in Chrome/Edge on desktop and mobile before publishing.

## Troubleshooting

- Cannot reach localhost: keep the server terminal running.
- Port already in use: stop the old server or change PORT in backend/.env.
- Old design: confirm you opened the new extracted folder, then hard-refresh.
- Missing images: extract the entire ZIP, including public/images. Use localhost, not file://.
- Old sample bag contents: IDs without a number map to product 1. Invalid or unavailable items are omitted; you can start a fresh bag.
- Admin unavailable: set a 12+ character ADMIN_PASSWORD and restart.
- Sample catalogue changes not appearing: owner edits override the initial seed. Edit using the owner panel, or stop the server and rename backend/data/products.json to a backup to reload products.seed.json.

## Update 2.1: customer accounts and compact photos

After updating, stop the old server, run npm ci inside backend, then start it again with RUN-WINDOWS.bat. Use My Account in the store navigation to create a customer login. No customer password or mail-service configuration is required from the owner. Customers must save the recovery code shown after registration; email reset is not available. Guest checkout remains supported.

The update includes responsive compressed product images, smaller adaptive photo areas, safer form startup, and checkout synchronization with bag edits in other tabs. Checkout now asks for review if current prices or stock change. The account profile can prefill delivery details, and signed-in requests appear in private history. No payment is collected.

Proxy hosting: configure TRUST_PROXY using the real proxy addresses; see CONFIGURATION.md. Leave it empty for a direct localhost server.

## Free trial on GitHub Pages

GitHub Pages hosts static files only, so it cannot run the backend. `npm run build:preview` inside backend exports a browse-only copy to `dist`: catalogue, search, filters, galleries and the bag work; customer accounts, enquiries and order requests are switched off and nothing a visitor types is sent. The copy asks search engines not to list it and uses public/products.seed.json and public/store.config.json.

To show your admin-panel products, photographs and store details in the trial, run `npm run sync:trial` inside backend, then commit and push. It copies only the catalogue and store details, never customers, orders or enquiries.

`.github/workflows/pages.yml` tests, builds and publishes the preview on every push to main. In the GitHub repository choose Settings → Pages → Source: GitHub Actions once. The address is `https://<account>.github.io/<repository>/`; no domain is needed.

backend/.env and backend/data are listed in .gitignore because they hold your password and customer records. Never add them to GitHub; back them up separately. Uploaded photographs in public/images/uploads are included, because every visitor can already see them.

## Managing the whole store from the owner panel (2.2)

Open /admin.html and sign in. **Sarees**: add, edit or delete sarees, photographs, price, stock, fabric, length, blouse piece and care. **Store details**: store name, announcement, contact details, home page, shop page, Our Story text and photograph, delivery text, colours and collections. **Orders & enquiries**: customer requests.

Store details are saved in backend/data/settings.json and take priority over public/store.config.json, which now only supplies the starting values. Include backend/data and public/images/uploads in your backups.

## WhatsApp ordering

Save your WhatsApp number in the owner panel under Store details → Contact details. "Order on WhatsApp" then appears in the bag and at checkout, and an enquiry button on each saree. It opens WhatsApp with the sarees, quantities and subtotal filled in; the customer presses send. These orders arrive in WhatsApp only: they are not saved in the owner panel, no stock is reserved and no payment is taken. Leave the number blank to hide the buttons. It also works in the GitHub Pages trial after `npm run sync:trial`.

## Owner panel on the GitHub site

Open https://anantaions.github.io/laxmi-handlooms/admin.html and sign in with a GitHub access key instead of ADMIN_PASSWORD. Create the key at https://github.com/settings/personal-access-tokens/new while signed in as the repository owner: Only select repositories → laxmi-handlooms; Repository permissions → Contents → Read and write; choose an expiry date. Give it no other permission. Treat it like a password: anyone holding it can change the shop and its code. Revoke it on GitHub if it is ever lost.

Each save is a commit, so earlier versions can be recovered. The shop republishes in about two minutes. Photographs and details saved here are public, including those removed later, which stay in the repository history. Orders and enquiries are not available there.

Use one panel as your main one. To bring online changes to this computer run `git pull`; products or store details already saved in the local panel (backend/data) take priority on this computer, and `npm run sync:trial` replaces the online catalogue with the local one.
