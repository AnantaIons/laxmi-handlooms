# Configuration guide

## 1. Public store settings: public/store.config.json

Edit this JSON using VS Code. Keep double quotes and commas valid. Refresh the website after saving.

| Setting | Purpose |
|---|---|
| brand.name | Store name in navigation, footer and browser titles |
| brand.tagline | Footer tagline |
| brand.description | Page meta description |
| brand.announcement | Announcement strip |
| brand.favicon | Favicon file path |
| theme.background / surface / accent / text / muted / border | Six-digit hex colours |
| commerce.currency / locale | Display currency and number format, e.g. INR and en-IN |
| commerce.demoNotice | Demo disclosure in the footer |
| commerce.mode | Currently only order-request is implemented; changing this does not enable payments |
| contact.email / phone / whatsapp / address / hours | Contact details; blank entries are hidden |
| homepage.eyebrow / title / description | Homepage introduction; use \n for a line break in title |
| homepage.heroProductId / heroCaption | Large hero product and its caption |
| homepage.featuredIds | Product IDs to feature, in display order |
| homepage.featuredTitle | Featured section title |
| homepage.showCategories / showFeatured | Show or hide homepage sections |
| categories | Category names, slugs and short descriptions |
| navigation | Link labels and local HTML page destinations |
| content | Story, contact heading/body, and footer copy |
| deployment.apiBaseUrl | Backend origin; empty for the normal same-host setup |
| deployment.assetBaseUrl | Image/media origin; empty uses the API origin or current site |

Do not enter passwords, payment secrets or database credentials in this file. Every visitor can fetch it. Changing the displayed currency does not perform exchange-rate conversion; update prices separately. The handwritten editorial page paragraphs remain editable in their HTML templates.

## 2. Initial catalogue: public/products.seed.json

Contains 25 products. Each has id, name, category, price, stock, description and an images array. Prices are whole currency units in this learning release. Each image has src, alt and label. Keep each product ID unique and category names consistent with store.config.json.

Initial gallery example:

```json
{
  "id": "chanderi-1",
  "name": "Chanderi 1",
  "category": "Chanderi",
  "price": 2499,
  "stock": 10,
  "description": "Your verified product description",
  "images": [
    {"src":"images/chanderi-1/front.png","alt":"Front view","label":"Front"},
    {"src":"images/chanderi-1/back.png","alt":"Back view","label":"Back"},
    {"src":"images/chanderi-1/detail.png","alt":"Pallu and border detail","label":"Detail"}
  ]
}
```

Once the owner panel saves a product, backend/data/products.json becomes the active catalogue for all pages and APIs. Edit through the owner panel rather than changing the seed after that point. The frontend no longer uses separate duplicated product arrays.

## 3. Private deployment settings: backend/.env

Copy .env.example to .env. Node loads it on startup.

- PORT: server port, normally 3000 locally.
- ADMIN_PASSWORD: your own private password, at least 12 characters.
- SITE_ORIGIN: exact public frontend origin for HTTPS or split hosting, without a trailing slash.
- DATA_DIR: optional absolute persistent data directory. Default: backend/data.

Restart the server after private setting changes. Never commit or share your real .env.

## 4. Moving the website

Move the entire project, its configured data directory, and public/images/uploads. Do not copy only the HTML files. You need a Node host for APIs/admin/uploads. Static-only hosting will not run those features. Keep the backend and frontend together for the easiest deployment.

## 5. Owner photograph workflow

Sign in → choose an existing product or add one → select files → Upload selected photographs → edit labels/alt text → arrange with arrows or Make main → Save product. Refresh the public product page. New products automatically appear in their category; feature them on the homepage by adding their IDs to homepage.featuredIds.

## Customer accounts and responsive images (2.1)

Customers use My Account to register, sign in, save delivery details, view their own order requests, change passwords, and recover access with a private recovery code. Passwords use salted scrypt hashes; session cookies are HttpOnly and SameSite=Lax, with Secure enabled for HTTPS. Customer sessions expire after seven days or a server restart. Recovery codes rotate after use or a password change. Email verification and email-based password reset are not configured. The account email is a login identifier, not proof of mailbox ownership. Only orders placed while authenticated appear in account history; guest orders are never linked merely by matching email.

Customer records are stored in the private data directory alongside orders. Back up that directory and protect it from public access. Continue using one server process with durable storage. Account cookies require the frontend/API to share a site; use the default same-origin deployment or HTTPS subdomains of the same domain. Unrelated frontend/backend domains are not supported for customer sign-in.

Set TRUST_PROXY only when hosting behind a reverse proxy. Use the actual proxy IP address, CIDR, or loopback for a proxy running on the same machine. Comma-separated entries are supported. Empty/false keeps direct-client behavior. Boolean true and numeric hop counts are rejected so arbitrary forwarded headers cannot bypass rate limits. Your proxy must overwrite untrusted forwarded headers. Set SITE_ORIGIN to your public HTTPS origin as well. The exact proxy value depends on the host and is not guessed automatically.

Product API responses include WebP variants at up to 240, 480, 800 and 1200 pixels wide. Browsers choose an appropriate size; full originals load only when opening product zoom. New owner uploads are validated and converted to WebP, stripping embedded metadata. Optimized files are generated in public/images/optimized and can be regenerated. Keep sharp installed: run npm ci in backend after updating dependencies. Run npm run optimize:images to warm the seed catalogue variants. Cards now use four columns on desktop, three on tablets and two on phones, with bounded image heights and object-fit: contain to show the full drape.

Run npm test for API/security checks. Install development dependencies and Chrome to run npm run test:browser. These tests use temporary customer/order data. Browser screenshots are written inside backend.
