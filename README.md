# KRJ Custom Fabricating website

The business website (krjfabricating.ca), rebuilt 2026-12-20 to replace the GoDaddy-hosted copy.
Plain static pages, built by `build.js` from:

- `content/site.json`: all the words (business info, products, tables, FAQ). Set `"live": true` when
  the domain points here (turns on Google indexing and writes the CNAME file).
- `photos/<category>/`: the photos. Folder names match the category ids in site.json:
  `toolboxes, slip-tanks, stairs, repairs, firepits, benches, signs, privacy-panels, custom`.
  - `photos/home/`: the big rotating photos at the top of the home page (the first one is also the link-share picture).
  - `photos/shop/`: the shop photo on the home page.
  - Newest photos (by the date the phone took them) show first, in the gallery and in "Recent jobs".

## "Who it's for" tags (gallery)
`content/tags.json`: each photos/ folder has default tags (trucks, farm, home, business, industrial),
and single photos can be re-tagged by path. New photos get their folder's tags automatically.

## Adding photos (no tools needed)
1. On github.com open this repo, then `photos`, then the folder (for example `firepits`).
2. **Add file → Upload files**, drag the photos in (straight off the phone is fine, big is fine), **Commit changes**.
3. About a minute later the site is updated. The robot shrinks big photos to ~2400 px and builds
   the smaller copies the pages use. To remove a photo, open it and click the trash icon.

On a phone: open github.com in the browser (not the app), sign in, and do the same steps.

## Build locally
```
npm ci
node tools/shrink-photos.js   # optional: shrink new photos in place
node build.js                 # -> dist/
node tests/check.js           # broken-link check
```

## Quote form
Posts to FormSubmit (formsubmit.co) -> daniel@krjfabricating.ca, with up to 10 MB of attachments
(photos are shrunk in the browser first, so 10+ phone photos fit). The first submission from a new
web address may send a one-time "activate this form" email to that inbox.

## Hosting
GitHub Pages via `.github/workflows/deploy.yml` (build + publish on every push to main).
Domain DNS is at GoDaddy (domaincontrol.com); email is Google Workspace (MX records stay as they are).
