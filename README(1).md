# Spaza Finder

> A community-built map for finding spaza shops and tuck shops in South Africa, most of which aren't on the big map apps.

![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)

**Live site: [spaza-finder.co.za](https://spaza-finder.co.za)**

<!-- Add a screenshot or GIF of the app at docs/screenshot.png, then keep this line -->
![Spaza Finder screenshot](docs/screenshot.png)

## Why this exists

Spaza shops and tuck shops are part of everyday life in South Africa, but most of them can't be found on Google Maps. Spaza Finder lets anyone drop a pin for a shop, add its opening hours and what it sells, and lets everyone else find the nearest one and get directions in a single tap.

It is also a learning project. It is a complete full-stack app built from scratch, with no framework and no build step, so that every layer (map, database, login, security, hosting, domain) is something I had to understand properly.

## Features

- **Interactive map** of South Africa with a pin for every shop, built on Leaflet and OpenStreetMap
- **Shop details in a popup:** name, opening hours and what the shop sells
- **Directions in one tap**, which opens the visitor's maps app, plus **copy coordinates** as a fallback for any other app
- **Add a shop** by tapping the map. Signed-in users give the name, opening hours, a description, and answer a **consent question** about publishing the address
- **Sign in with Google or an email magic link**, with no passwords to store
- **Remove your own shops.** Removal is a soft delete, so mistakes can be undone
- **Report a shop** (closed, wrong location, duplicate, false information, owner request, other). One report per person per shop, and reports are private
- **Find my location** button that zooms to the user and shows an accuracy circle
- **Mobile-first layout** with a bottom menu, built for small screens and prepaid data
- **Counters** for the number of shops and the number of visitors
- **About, Terms and Privacy** pages

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Front end | HTML, CSS and vanilla JavaScript (ES modules) | No framework and no build step, so every line is mine to understand and the site stays light |
| Map | [Leaflet](https://leafletjs.com) 1.9 with [OpenStreetMap](https://www.openstreetmap.org) tiles | Free, open and well documented |
| Backend | [Supabase](https://supabase.com): Postgres, Auth, auto-generated API | A real database with login and security rules, without writing a server |
| Login | Google OAuth and email magic links | Passwordless sign-in is simpler and safer to run |
| Hosting | GitHub Pages | Free static hosting that redeploys on every push |
| Domain | `.co.za` through domains.co.za | A local address people can trust |

## How it works

```mermaid
flowchart LR
    B["Visitor's browser"] -->|"loads the site files"| GH["GitHub Pages"]
    B -->|"map images"| OSM["OpenStreetMap tiles"]
    B -->|"sign in"| G["Google OAuth"]
    G --> SB
    B -->|"API calls with the public key"| SB["Supabase API"]
    SB --> DB[("Postgres with Row Level Security")]
```

1. The browser loads static files from GitHub Pages. There is no server of my own.
2. JavaScript in the page talks straight to Supabase's API, using a public key.
3. Postgres decides what each request is allowed to do, using Row Level Security rules that look at who is signed in.

## Security and privacy design

The key in `js/app.js` is Supabase's **publishable** key. It is public by design: anyone can read it in their browser. What keeps the data safe is **Row Level Security** in the database, not hiding the key. The `secret` and `service_role` keys are never used in this project and must never be committed.

| Table | Who | What they can do |
|---|---|---|
| `shops` | Anyone | Read shops that have not been removed |
| `shops` | Signed-in user | Add a shop as themselves, and update (soft delete) their own shops |
| `shops` | Nobody | Hard delete through the API |
| `reports` | Signed-in user | Send one report per shop |
| `reports` | Nobody through the API | Read reports |
| `site_stats` | Nobody directly | Only raise the visit count through the `record_visit()` function |

Other decisions:

- **Text typed by users is escaped** before it is put into a popup, so nobody can inject HTML or scripts.
- **Many spazas are run from homes**, so every listing asks about consent to publish the address, anyone signed in can report a pin, and owners can ask for removal (see the Terms page).
- **No personal data in the visit counter.** It stores one number, plus a marker in the visitor's browser so each browser is counted once.
- **The visitor's location is never sent to the server.** It is used in the browser to centre the map.

## Database

The full schema is in [`schema.sql`](schema.sql):

- `shops`: name, hours, description, coordinates, `address_consent`, `added_by` (filled in by the database from the logged-in user), `deleted_at` (soft delete)
- `reports`: reason, details, `reported_by`, with a unique rule of one report per person per shop
- `site_stats`: a single-row visit counter, changed only through `record_visit()`

## Project structure

```
spaza-finder/
├── index.html        the map
├── about.html
├── terms.html
├── privacy.html
├── css/
│   ├── style.css     map, header, dialogs and popups (mobile first)
│   └── pages.css     shared styles for the About, Terms and Privacy pages
├── js/
│   └── app.js        map, auth, adding, removing and reporting shops
├── logo/
├── schema.sql        database tables, security rules and functions
├── CNAME             custom domain for GitHub Pages
├── LICENSE
└── README.md
```

## Run it locally

You need a free Supabase account and a way to serve static files.

1. **Clone the repo**

   ```bash
   git clone https://github.com/aspectza27/spaza-finder.git
   cd spaza-finder
   ```

2. **Create a Supabase project**, open the **SQL Editor**, and run the contents of [`schema.sql`](schema.sql).

3. **Set up sign-in.** Under **Authentication → Sign In / Providers**, email is on by default. For Google sign-in, create an OAuth client in Google Cloud Console, add your Supabase callback address (`https://YOUR-PROJECT.supabase.co/auth/v1/callback`) as an authorised redirect URI, and paste the client ID and secret into the Google provider page in Supabase. Never put the client secret in this repo.

4. **Set the redirect address.** Under **Authentication → URL Configuration**, set the Site URL and add `http://127.0.0.1:3000/**` to the Redirect URLs.

5. **Add your keys.** In `js/app.js`, replace the Supabase URL and publishable key at the top of the file with your own (**Project Settings → API Keys**).

6. **Serve the folder** on port 3000. The app uses ES modules, so opening the file directly will not work:

   ```bash
   python3 -m http.server 3000
   ```

   Then open `http://127.0.0.1:3000`. Use the same hostname every time, because browsers keep separate sign-in sessions for `localhost` and `127.0.0.1`.

## Deploy your own

1. Push the repo to GitHub and turn on **Settings → Pages → Deploy from a branch → `main` / root**.
2. For a custom domain, add it under **Settings → Pages → Custom domain**, then add DNS records at your registrar: four `A` records pointing to GitHub Pages (`185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`) and a `CNAME` for `www` pointing to `YOUR-USERNAME.github.io`.
3. Tick **Enforce HTTPS** once GitHub has issued the certificate. Location and login both need HTTPS.
4. In Supabase, set the Site URL to your domain and add it to the Redirect URLs.

## What I learned

- **Row Level Security is the real security.** Because the API key in the browser is public, every rule has to live in the database. I tested the rules by trying to break them.
- **OAuth is mostly about getting URLs exactly right.** A mismatch between `localhost` and `127.0.0.1` caused sign-in loops, and a wrong client secret produced "Unable to exchange external code".
- **Free email sending is heavily rate limited**, which pushed me to add Google sign-in.
- **Google's consent screen shows the Supabase project address** until the app's branding is verified, and verification needs a domain I own and a privacy policy on it.
- **CSS specificity bites.** An `#id` rule that hides an element beats a toggled class unless the class rule is at least as specific.
- **One missing element can break a whole script.** A single `null.addEventListener` stopped everything below it, so I learned to read the first red error in the console and to guard optional elements.
- **Soft deletes are kinder than hard deletes** when real people can make mistakes.
- **Privacy is a product decision.** Shops run from homes changed the design: consent question, reports, removal requests.
- **Dev tools can mislead.** Geolocation failed in my browser because of its location provider, not my code. A real phone settled it.

## Roadmap

- [ ] Hide `added_by` from public reads by serving shops through a view
- [ ] Hide or blur the pin of shops added without address consent
- [ ] Hide a shop automatically when several different people report it
- [ ] "Still open?" confirmations and a last-verified date
- [ ] Warn when a new pin is added close to an existing one
- [ ] A "use my current location" button inside the add-shop form
- [ ] Marker clustering for large numbers of pins
- [ ] Installable PWA with offline map caching
- [ ] Translations (isiZulu, Sesotho, Afrikaans)
- [ ] Automated tests for the database rules

## Contributing

This is a small solo project, so replies may be slow, but issues, bug reports and suggestions are welcome. If you would like to send a pull request, please open an issue first so we can agree on the idea. Never commit secrets: only the Supabase URL and publishable key belong in the code.

## Licence

The code is released under the [MIT Licence](LICENSE). The name "Spaza Finder" and the logo are not covered by that licence and may not be reused.

## Acknowledgements

- Map data &copy; [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors. The free tile servers are meant for light use, so a tile provider will be needed if traffic grows
- [Leaflet](https://leafletjs.com) for the map library
- [Supabase](https://supabase.com) for the database and authentication
- [GitHub Pages](https://pages.github.com) for hosting

## Contact

Questions, feedback, or a shop owner who wants a pin changed or removed: [your email address]
