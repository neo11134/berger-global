# BERGER GLOBAL EXPO — launch readiness

The public site remains a demonstration plus email enquiry preparation. It contains no confirmed exhibitor listings, prices of actual products, signed deals, or scheduled live events.

## Release gate

- Public navigation, mobile layout, RU/EN/ZH and all internal links: browser tests in tools/check_expo.cjs.
- Static deployment: expo.html is an existing entry in tools/deploy.py's whitelist. Do not copy backend files into the document root.
- Check the exact live HTML and complete a mobile Safari walkthrough after host synchronisation. Browser tests on desktop/mobile viewport Chromium are not iPhone Safari verification.
- Existing owner login and private state: verify backup and the owner-only pilot first. Do not create real customers or upload real files until refreshed HTTPS authentication, CSRF, account isolation, uploads, rate limits and permission tests have been completed.
- The admin workspace, exhibitor approval, internal tariffs, events and reservations do not automatically publish any public data.
- Real suppliers: obtain written permission for logo, imagery, descriptions, catalogue and approved contact channel; review each listing and applicable product documentation. Use generic booths until approval.
- Payment provider, contracts, tax/fiscal obligations and privacy requirements are separate launch gates. No online payments at present.
- Analytics remains off until the optional private endpoint and consent/privacy/rate-limit review are complete.

No customer or exhibitor material, credentials or private database may be committed to this public repository.
