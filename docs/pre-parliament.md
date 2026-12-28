# Valmistelussa

The tracker covers active legislative projects (including regulations) returned by the public [Hankeikkuna API](https://api.hankeikkuna.fi/api). The source is published by the Prime Minister’s Office under CC BY 4.0. Ministry names come from the API’s asettajat directory.

Run `node scripts/sync-pre-parliament.mjs` to refresh the snapshot. The script queries all pages of active projects, reads the public proposal listings and detail pages from the [new Lausuntopalvelu](https://uusi.lausuntopalvelu.fi/fi/proposals), and joins open requests by project code or case number. It keeps each distinct consultation, sorted by deadline. The earliest request is also stored in the original single-request field for compatibility. Requests without a matching identifier do not appear in the tracker. The old service is being retired in January 2027, so the new service is used directly.

The new service’s pages contain server-rendered metadata. Their format can change. A failed request, missing first listing, missing detail, repeated page or large drop in project count prevents replacement of the previous snapshot. Check the source pages and tests if the site changes. The JSON is written atomically after a successful refresh.

Dates are evaluated in Europe/Helsinki. Publication and deadline dates are inclusive. The interface recalculates remaining days and removes expired requests from the open tab even between daily builds. Hankeikkuna’s linked HE identifier determines the submitted status. A project may also have an open consultation. The snapshot’s days_remaining is measured on its date.

Run `node --test tests/pre-parliament.test.mjs` for parsing, matching, date and snapshot checks. The public file is `data/lawmaking/pre_parliament.json`.
