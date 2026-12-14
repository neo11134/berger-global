# REG.RU staging readiness

Do not publish backend/account.php by extending the 37-file deploy allowlist until readiness and security acceptance are complete.

1. Run tools/check_host.py with the existing site root and private deployment-state directory. It creates a temporary synthetic SQLite database and deletes it; it does not create actual accounts, update the site, or access existing customer databases. It checks PHP CLI >=8.1, PDO SQLite, sessions, and a SQLite write transaction.
2. CLI readiness is not proof of web FastCGI compatibility. In the authenticated hosting control panel confirm the domain's actual PHP version and extensions, private storage permissions and HTTPS. Do not publish phpinfo or a diagnostic endpoint.
3. Create isolated staging with synthetic data; test login, logout, CSRF, account and role isolation, password recovery process, download authorization, server configuration, backups and restoration. Review legal seller, privacy and data-retention requirements.
4. Production activation requires explicit acceptance, verified HTTPS, appropriate user notice and a reviewed deploy path. The current public static catalogue remains unchanged.

The probe reports capability flags and PHP executable paths only; do not copy credentials or real databases into a GitHub repository. No paid services are provisioned by this probe.
