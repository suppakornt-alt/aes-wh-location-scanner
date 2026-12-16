# wh-location3d — 2026-12-04

## Summary

Resolved an Apps Script authorization interruption after linking the script to
the standard Google Cloud project `457054725392`, which is also used for the
application's Google Sign-In flow.

## Problem

The owner changed the Apps Script project's linked Google Cloud project to the
standard project used by Google authentication. Apps Script revoked the
previous authorization grants associated with the old linked project. As a
result, previously authorized users—including the owner—could no longer use
the web app until authorization was granted again.

This did not mean that the Google Cloud project or the Apps Script project was
deleted. It was an authorization reset caused by changing the Apps Script
Cloud-project association.

## Resolution

- The owner reauthorized the Apps Script project using the owner account.
- The standard Google Cloud project link was kept; linking a standard project
  is not inherently a problem for this application.
- The web app continues to run under the deploying/owner account, so the
  owner authorization supplies Apps Script's Google Sheets access for backend
  operations.
- Workers still authenticate to the application through Google Sign-In and
  must pass the backend's allowed-email checks. Their application sign-in is
  separate from the owner's Apps Script authorization.

## Decisions and safeguards

- Do not change the Apps Script linked Cloud project again without reviewing
  the authorization and deployment impact first.
- If the web app is configured to execute as the accessing user in the future,
  each worker may need to authorize Apps Script separately. Keep the current
  execute-as-owner model unless the security design is intentionally changed.
- If the owner loses access to the Sheets, the web app's backend operations can
  fail because they run under the owner's authority.
- A standard Cloud project change may require users to authorize again; this
  is reauthorization, not a code change or a Git/clasp deployment requirement.

## Verification

- The owner confirmed that granting permission to the Apps Script account
  restored access.
- No frontend or backend source files were changed for this incident.
- No Git push, `clasp.cmd push`, or web-app code deployment was required.

## Known risks

- The web app's availability depends on the deploying owner's Google account
  retaining access to the warehouse Sheets and remaining active.
- The frontend Google Sign-In client ID and backend ID-token audience must
  remain aligned with the intended Google Cloud project.

## Next steps

1. Test the web app with the owner account and one company worker account.
2. Confirm the deployment still executes as the owner and has the intended
   access setting.
3. Record any remaining login or data-access error separately from this
   authorization-reset incident.
