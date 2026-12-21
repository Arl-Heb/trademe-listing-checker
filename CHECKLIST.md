# Checklist

Go through this before merging any change. If a point doesn't apply to this project, skip it.

1. **Secrets.** No keys or passwords in browser code or in the repo.
2. **Database.** Every table is locked down (row-level security or equivalent). Nothing is open by default.
3. **Auth.** Logins, roles and admin pages are checked on the server for every page and action. Nobody can sign up as an admin. Admins use two-step login.
4. **Rate limits.** Login, password reset, checkout and anything that sends email are rate limited.
5. **Other people's data.** Changing an id in a URL or request can't show or change someone else's data.
6. **Input.** All input is validated. Uploads are checked by their real file type and size, and the server picks the file name.
7. **Money.** Prices, totals and payment status are decided only on the server or by the payment webhook.
8. **Leftovers.** No test accounts, seed data, old pages or unused routes in production.
9. **Errors.** Visitors see a plain error page. Details go to the logs only.
10. **Dependencies.** Updated and audited. CI and build tools are pinned to exact versions.
11. **Cookies.** Session cookies are HttpOnly and Secure.
12. **Backups and logs.** Backups exist and a restore has been tested. Important actions are logged.
13. **Dates.** Dates use the right local time zone and still work across daylight saving changes.
14. **Saving.** Every save checks for errors before showing success.
15. **Money storage.** Amounts are stored in whole cents.
16. **Tidy.** No broken links, placeholder text or missing database indexes.
