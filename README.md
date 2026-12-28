# Rebely store 😺

A responsive, dark-purple neon storefront for anime-inspired digital editing products. Built with plain HTML, CSS and JavaScript, so it can be hosted on GitHub Pages.

## Included
- Responsive landing page and product grid
- PFP, CC, Shake and AMV category filters
- Search, cart, quantity controls and totals
- Checkout form and UPI deep-link handoff
- Sample products and prices you can edit

## Run locally
Open `index.html` in a browser. For a more reliable local preview, use VS Code's Live Server extension.

## Configure before publishing
1. Open `script.js`.
2. Replace `YOUR-UPI-ID@upi` with the UPI ID belonging to the store owner.
3. Change `payeeName` to the exact payee name customers should see.
4. Edit the `products` array: names, descriptions, prices and categories.
5. Add your own support/contact details and a clear delivery, licence and refund policy in `index.html`.

**Payment limitation:** This is a static storefront. The UPI button opens a UPI app with the amount and payee details; it does not verify payment, create a trusted order record, or automatically deliver files. The customer can copy an order summary. Verify payments in your own UPI app/bank account before delivering anything. Never ask customers for their UPI PIN or OTP. For automatic verification and secure delivery, add a trusted payment provider and a backend/serverless function; do not put secret API keys in this repository.

## Publish with GitHub Pages
1. Create a GitHub repository, e.g. `rebely-store`.
2. Upload `index.html`, `styles.css`, `script.js` and `README.md` to the repository root.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch **main** and folder **/(root)**, then Save.
6. Wait for the Pages deployment. Your site URL will appear in the Pages section.

## Important
- Only sell assets you created or have permission/licences to distribute.
- Use original artwork or properly licensed previews; do not assume anime screenshots, characters, music or other fan content are cleared for commercial resale.
- Add terms, privacy information and a contact method before accepting real orders.
