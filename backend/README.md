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
