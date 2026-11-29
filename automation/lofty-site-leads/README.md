# Lofty site leads relay (n8n)

Every anthonystolp.com form that pushes a lead to Lofty sends it here, and this workflow
creates the lead in Lofty. The site never calls `api.lofty.com` itself (T-139).

**Why it exists.** On 2026-11-28 a fresh Lofty key made for the site answered 401, code
200136: "restricted as a security precaution and only works from approved IP addresses".
Lofty treats hosting provider traffic and changing IPs as a trigger and offers no self
service unrestrict. Vercel functions run from changing AWS IPs. The n8n server on
n8n.unchonk.com has a fixed IP, and its `n8n_leads` Lofty key works there.

The relay is best effort. Supabase and the lead email stay the record of every lead; if n8n
is down or Lofty refuses, only the Lofty copy is lost, and the site logs why.

## What it does (flow)

```
Site Lead Webhook   POST /webhook/lofty-site-lead, Header Auth on X-Lofty-Relay-Secret
  -> Validate Lead  firstName required; only firstName, lastName, emails, phones,
                    source, tags, content; names capped at 30, each tag at 64
  -> IF Valid
       no  -> Respond Bad Request   400 {status: 400, id: null, error}
       yes -> Lofty: Create Lead    POST https://api.lofty.com/v1.0/leads
              -> Read Lofty Reply
              -> IF Created
                   2xx  -> Respond Created        200 {status, id}
                   else -> Respond Lofty Failed   502 {status, id: null, error}
```

- **A request without the secret creates nothing.** n8n's Header Auth rejects it with 403
  before any node runs.
- **The site reads the reply.** `src/lib/lofty.ts` logs anything but a 2xx with its status
  and body, and takes the lead id from `id` on a 200. `status` is Lofty's own HTTP status,
  or `null` when Lofty could not be reached at all.
- **The body the site sends** is built in `createLoftyLead` in `src/lib/lofty.ts`. A field
  added there must be added to `ALLOWED` in **Validate Lead** too, or every lead answers 400.

## The sources Lofty recognizes

Lofty files a lead under its `source` only when it already knows the name. Measured through
this relay on 2026-11-28 (T-141):

| `source` sent | Lofty's Source field |
|---|---|
| `Website` | Website |
| `Open House` | Open House |
| any other name, such as `anthonystolp.com Contact` | Other, with the name added as a tag |

Lofty's API docs list `source` as a plain string, with no list of valid names and no way to
add one. So the site sends `Open House` for open house sign ins and `Website` for every
other form, and puts the form's own name (`anthonystolp.com Contact`, `anthonystolp.com
Home Value` and the rest) in `tags`. The relay passes both through unchanged.

## One time setup

Done by AJ or a lead session after the site change is merged. Nothing here creates, prints
or rotates a Lofty key.

### 1. Make the shared secret

Generate a long random value on your own machine, and keep it out of the repo, the ticket
and any chat:

```
openssl rand -hex 32
```

It goes in two places: the n8n credential in step 2 and `LOFTY_RELAY_SECRET` in Vercel in
step 4.

### 2. Create the two n8n credentials

In n8n, **Credentials, Add credential**, type **Header Auth** for both:

| Credential name | Header name | Header value |
|---|---|---|
| **Lofty Relay Secret** | `X-Lofty-Relay-Secret` | the secret from step 1 |
| **Lofty n8n_leads** | `Authorization` | `token <the n8n_leads key>` |

The Lofty value is the word `token`, a space, then the key. **Never `Bearer`.** The
`n8n_leads` key is under **Settings, Integrations, API** in Lofty; it is the key that works
from this server's IP.

### 3. Import and activate the workflow

1. In n8n, **Workflows, Import from File**, and pick `lofty-site-leads-webhook.json`.
2. Open **Site Lead Webhook** and select the **Lofty Relay Secret** credential.
3. Open **Lofty: Create Lead** and select the **Lofty n8n_leads** credential.
   The import ships placeholder credential ids (`REPLACE_WITH_*`), so both have to be
   picked by hand.
4. Save, then switch the workflow to **Active**.
5. Copy the **Production URL** from **Site Lead Webhook**. It looks like
   `https://n8n.unchonk.com/webhook/lofty-site-lead`.

### 4. Set the site's variables in Vercel

In the Vercel project, **Settings, Environment Variables**, for Production (and Preview if
previews should reach Lofty):

| Variable | Value |
|---|---|
| `LOFTY_RELAY_URL` | the Production URL from step 3 |
| `LOFTY_RELAY_SECRET` | the secret from step 1 |

Then redeploy, since a running deployment does not pick up new variables. Nothing reads
`LOFTY_API_KEY` any more, so it can come out of Vercel too. Until both
variables are set, the site makes no Lofty call and logs one warning per lead naming the
missing variable.

## Testing (do in order)

Run these from any machine. Replace `<URL>` and `<SECRET>` with the values above.

1. **No secret, nothing created.** Expect `403`:
   ```
   curl -s -i -X POST "<URL>" -H "Content-Type: application/json" \
     -d '{"firstName":"Relay","source":"Website"}'
   ```
2. **Bad body, nothing created.** Expect `400` and `"firstName is required"`:
   ```
   curl -s -i -X POST "<URL>" -H "Content-Type: application/json" \
     -H "X-Lofty-Relay-Secret: <SECRET>" -d '{"emails":["relay-test@example.com"]}'
   ```
3. **A real lead.** Expect `200` and `{"status":200,"id":"..."}`:
   ```
   curl -s -i -X POST "<URL>" -H "Content-Type: application/json" \
     -H "X-Lofty-Relay-Secret: <SECRET>" \
     -d '{"firstName":"Relay","lastName":"Test","emails":["relay-test@example.com"],"source":"Website","tags":["No phone","anthonystolp.com Contact"]}'
   ```
   Find the lead in Lofty under source **Website**, tagged **anthonystolp.com Contact**,
   then delete it. A `502` with `"status":401` means the **Lofty n8n_leads** credential is
   wrong: check that the value starts with `token ` and that it is the `n8n_leads` key.
4. **From the site.** After the Vercel redeploy, submit one form on anthonystolp.com and
   confirm the lead appears in Lofty within a minute, under source Website (Open House for
   an open house sign in) and tagged with the form's anthonystolp.com name.
   Delete it in Lofty and in `/admin/leads` afterwards. If it does not appear, the Vercel
   function log carries a `[lofty]` line with the reason.

## Files

- `lofty-site-leads-webhook.json`: importable n8n workflow. Credentials are referenced by
  name only.
- `README.md`: this file.
