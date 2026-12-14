# BERGER CLIENT ACCOUNT — staging only

This implementation is deliberately outside the existing 37-file public deployment whitelist. It is not a live service and must not be copied to the document root before security and hosting acceptance tests.

## Included
- Invite-only accounts, password hashing, HTTPS-only sessions, CSRF protection, per-IP and per-account login limits.
- Private SQLite database, per-user order visibility and server-side price calculation (all ten products: RUB 49,990).
- CLI account provisioning and order-status changes; no public admin or self-registration.
- No payment, mail delivery, password recovery, automatic licensing, customer documents, or patient data.

## Activation gate
1. Confirm actual REG.RU PHP version (>=8.1), PDO SQLite, HTTPS configuration and PHP environment variable support. Establish a state directory outside the web root, mode 0700, owned by PHP service user; set BERGER_ACCOUNT_STATE to its absolute path for CLI and web processes. Never publish database or secrets.
2. Run `php -l account.php`, `php account.php test`, then initialize a disposable database with `php account.php init`. Exercise invitation via secure non-echoing stdin, login/logout, session expiration, CSRF, throttling, duplicate orders, invalid price inputs, and two-account isolation in staging. Check file permissions and error logging, quotas, SQLite concurrency and backup restoration. No real customer information during testing.
3. Review privacy and data-retention requirements and applicable data residency, confirm operating entity and access procedures, define account recovery and support. Add appropriate privacy notice and production monitoring. Conduct independent security review.
4. Only after approval, publish to /account.php with a separately reviewed deployment change. The existing pinned deploy script does not copy backend files. Keep the public site's current order centre unchanged until acceptance. Do not expose an untested registration/login page.
5. Establish private database backups, never include them in GitHub or public web-root archives. Provision accounts via CLI without exposing passwords in shell history or logs. Order status changes are via CLI, not a finished administration panel.

Pricing is indicative; the account records enquiries, not payments or contract acceptance. The source can be public, but all runtime secrets and customer records must remain outside it.

## Administration (staging)
A separate admin role is provisioned only via CLI `invite-admin EMAIL`, password via secure stdin. Existing customers remain unprivileged. The administrator sees a paginated, status-filtered order queue, recent accounts and audit entries. Status changes follow new → review → accepted → closed, with cancellation permitted before closure. Customer accounts cannot invoke administrator actions. CLI enable/disable commands affect future authorized requests; operational review of session invalidation and recovery is required before launch. The public demos remain freely accessible, and there is no license enforcement or payment processing. Test admin/customer separation and order transitions before enabling production.

## License registry and manual payment reconciliation (staging)
- Only an authorized CLI operator may record an independently verified payment using `confirm-payment ORDER_ID REFERENCE RUBLES`. Use a unique non-sensitive reconciliation reference, not card or bank account data. Exact order amount and accepted/closed status are required. No payment gateway or bank verification is implemented.
- `issue-licenses ORDER_ID` creates one entitlement record per ordered product after manual payment confirmation, and does not recreate revoked records. `revoke-license LICENSE_ID` revokes a specific record. Cancelling an order revokes its associated records; it does not initiate a refund. Refunds, tax/receipt obligations and contract terms require a separate reviewed process.
- Customers see only their own records; the administrator sees the recent registry. No activation key, protected executable, download, or access enforcement exists yet. The public demos remain public. Do not equate a registry entry with delivered commercial software.

## Protected delivery (staging)
Keep all paid ZIP files outside the public web root, under BERGER_ACCOUNT_STATE/packages (0700 directory, 0600 files). Use an independently verified, malware-scanned commercial archive, no real customer data. Name e.g. OFFICE-2.2.zip. Run register-release OFFICE 2.2 via CLI; it records the archive hash and size, not the file itself. withdraw-release OFFICE disables new downloads. Version and file contents must be managed as immutable releases by a trusted operator. A POST download request checks current account, license, order and payment, validates the path and SHA-256, then serves the ZIP. A downloaded offline file cannot be remotely revoked; license revocation stops future downloads only. This is not DRM. ZIP structure and contents require separate pre-release review; a signature check is not malware scanning. No commercial archives or credentials are committed. Test real HTTP sessions, CSRF, account isolation and download headers in HTTPS staging before production. Payment gateway and fiscal receipts remain unimplemented.

## Payment reconciliation and refunds (staging)
The customer sees payment state and order information for requesting an invoice. No legally valid invoice, payment link, fiscal receipt or actual charge is produced. The operator must independently verify settlement. CLI payment-summary reports manually confirmed payments, full refunds and their difference, not bank balances or accounting profit. CLI record-refund ORDER_ID REFERENCE RUBLES records an already completed external full refund only; it never sends money. Partial refunds, chargebacks and automatic gateway events are not supported. Full refunds revoke the order's entitlements and block subsequent issuance and downloads. A new sale requires a new order. Before any real payments: identify the legal seller, agree pricing and license terms, select acquiring and fiscal receipt services, validate privacy and tax requirements, and implement authenticated provider-specific payment verification in a sandbox. Never collect card data in this application.
