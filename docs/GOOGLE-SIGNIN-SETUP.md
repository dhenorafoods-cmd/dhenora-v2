# Continue with Google – set up in 15 minutes

The **Continue with Google** button is already in the website's Login / Create Account window. It stays hidden until you give the site a Google **Client ID**, because a button that does not work is worse than no button. This guide gets you that Client ID.

You need: a Google account for the business (any Gmail), and your site live at https://dhenora.in.
You do NOT need: a Client Secret (the site never uses it – do not paste it anywhere), or any redirect URL.

## Part 1 – Google Cloud Console

**1. Make a project**
1. Go to **console.cloud.google.com** and sign in.
2. Top bar → project picker → **New project** → name `Dhenora` → **Create**. Make sure `Dhenora` is the selected project.

**2. Set up the consent screen (what customers see)**
Menu (☰) → **APIs & Services** → **OAuth consent screen** (this opens "Google Auth Platform"). Click **Get started**.
1. App name: `Dhenora` · User support email: your email → Next.
2. Audience: choose **External** → Next.
3. Contact email: your email → Next → tick the policy box → **Create**.

**3. Branding** (Google Auth Platform → **Branding**)
- App logo: `frontend/assets/logo.png` (square, under 1 MB; resize to 120×120 if Google asks)
- Application home page: `https://dhenora.in`
- Privacy policy link: `https://dhenora.in/legal/privacy.html`
- Terms of service link: `https://dhenora.in/legal/terms.html`
- Authorised domains: `dhenora.in`
- Developer contact email: your email → **Save**

**4. Data access** (Google Auth Platform → **Data Access**)
Only the three basic scopes are needed: `openid`, `.../auth/userinfo.email`, `.../auth/userinfo.profile`. Add them if they are not already listed → **Save**. Do not add any other scope (others trigger a long Google review).

**5. Create the Client ID** (Google Auth Platform → **Clients** → **Create client**)
1. Application type: **Web application**. Name: `Dhenora website`.
2. **Authorised JavaScript origins** → Add URI, one at a time, exactly like this (https, no slash at the end, no path):
   - `https://dhenora.in`
   - `https://www.dhenora.in`
   - `https://dhenora-v2-frontend.vercel.app`
3. **Authorised redirect URIs**: leave EMPTY.
4. **Create**. Copy the **Client ID**. It looks like `123456789012-abc123def456.apps.googleusercontent.com`. Close the window; ignore the Client Secret.
Google says changes can take from 5 minutes to a few hours to start working.

**6. Publish** (Google Auth Platform → **Audience**)
Publishing status says **Testing**. Click **Publish app** → **Confirm**. Until you do this, only people you list as test users can use the button. Because you only use basic sign-in scopes, no Google review is needed.

## Part 2 – give the Client ID to Dhenora (pick ONE way)

**Way A – Render (recommended):** Render → your API service → Environment → add `GOOGLE_CLIENT_ID` = the Client ID → Save (it redeploys, 2–3 minutes).

**Way B – Admin panel:** https://dhenora.in/admin → Settings → **Google Sign-In Setup** → paste the Client ID → **Save Google Client ID**. (This save button was broken in the previous zip because of a typo in its check; it is fixed in this one, so upload the new zip first.)

Either way, the button appears for customers within about 2 minutes (the product list is cached for a short time).

## Part 3 – test
1. Open https://dhenora.in in a **new Chrome window** (Ctrl+Shift+N works too) → press Login.
2. You should see a white **Continue with Google** button above the email/mobile fields, on both Login and Create Account.
3. Click it, choose a Google account. You should be signed in. In Admin → Customers a new customer appears with that email.
4. Sign out and Continue with Google again: it logs into the **same** account (it does not create a second one).

## If something goes wrong
| What you see | Cause and fix |
|---|---|
| No Google button | The site does not have the Client ID yet. Open `https://dhenora.in/api/public/storefront` and look for `"googleClientId":"1234…"`. If it is empty, redo Part 2 and wait 2 minutes. Also try Ctrl+Shift+R, and turn off ad-blockers (they can block `accounts.google.com/gsi/client`). |
| Button shows, popup says **Error 400: origin_mismatch** | The website address is missing in Part 1 step 5. Add it exactly (https, no slash). Wait a few minutes. |
| Popup says "Access blocked" / app not verified / not a test user | You are still in Testing. Do Part 1 step 6 (**Publish app**). |
| Toast "Google sign-in could not be verified" | The Client ID in the browser and on the server are different. Use the same ID everywhere (Render and Admin should hold the same value). |
| Toast "Google sign-in is not configured yet" | The server has no Client ID. Redo Part 2, Way A. |
| Toast "Account already exists. Sign in with your email or mobile number." | An older account with that email exists with a different record. Sign in with email/mobile, or ask me to look at it. |

## Good to know
- Anyone who signed up earlier with the same email, then taps Continue with Google, lands in that same account (Google has verified the email, so this is safe and expected).
- Google customers have no mobile number at first; the shop asks for it when they save their first delivery address.
- Optional later: in Google Search Console verify `dhenora.in` (a DNS TXT record), then in Google Auth Platform → Branding → **Verify branding**. This only makes your app name and logo show on Google's pop-up; sign-in works without it.
- If you add a new site address later (for example a new domain), add it to Authorised JavaScript origins too.
