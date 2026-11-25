# Staging — the real app, before production

https://staging.annapurna.my.id is the whole app for real: its own server
(`api-staging.annapurna.my.id`), its own database (`annapurna_staging` in the
same cluster), real email, photos and alerts. Every push to a work branch
deploys there (`.github/workflows/deploy-staging.yml`); production changes
only when a pull request is merged into `main`.

Costs nothing extra: the staging server shares the production server's App
Service plan (Basic B1 can run several apps), the website is a second Free
Static Web App, and the database is a second database in the same cluster.
The two share CPU and memory; staging traffic is tiny.

Once `STAGING_WEBAPP_NAME` is set, pull requests stop building the test-mode
preview: staging replaces it. Test mode stays in the code for the automatic
checks (`verify-market`, `verify-quality`).

## One-time setup (about 15 minutes)

Run these on your own computer, signed in with `az login`. Fill in the two
names at the top. Nothing secret is printed: values go from Azure to Azure
through shell variables. Never paste any of them into a chat.

```bash
RG=annapurna-rg
PLAN=<your App Service plan name>          # az appservice plan list -g annapurna-rg -o table
PROD=<your production App Service name>    # the AZURE_WEBAPP_NAME variable on GitHub
STG=annapurna-api-staging                  # must be unique on azurewebsites.net; change if taken
```

### 1. The staging server

```bash
az webapp create -g $RG -p $PLAN -n $STG --runtime "NODE:22-lts" --output none
az webapp config set -g $RG -n $STG --startup-file "pm2 start dist/index.js --no-daemon" --always-on true --output none
az webapp update -g $RG -n $STG --https-only true --output none

get() { az webapp config appsettings list -g $RG -n $PROD --query "[?name=='$1'].value" -o tsv; }
VAPID=$(npx -y web-push@3.6.7 generate-vapid-keys --json)
az webapp config appsettings set -g $RG -n $STG --output none --settings \
  NODE_ENV=production \
  MONGODB_URI="$(get MONGODB_URI)" \
  MONGODB_DB=annapurna_staging \
  JWT_SECRET="$(openssl rand -base64 48)" \
  CORS_ORIGINS=https://staging.annapurna.my.id \
  EMAIL_PROVIDER=acs \
  ACS_CONNECTION_STRING="$(get ACS_CONNECTION_STRING)" \
  EMAIL_SENDER="$(get EMAIL_SENDER)" \
  TRUST_PROXY=1 \
  DOCUMENTS_PROVIDER=azure \
  DOCUMENTS_ACCOUNT_URL="$(get DOCUMENTS_ACCOUNT_URL)" \
  DOCUMENTS_CONTAINER=verification-docs-staging \
  PHOTOS_CONTAINER=listing-photos-staging \
  ADMIN_EMAILS="$(get ADMIN_EMAILS)" \
  VAPID_PUBLIC_KEY="$(echo "$VAPID" | node -pe 'JSON.parse(require("fs").readFileSync(0)).publicKey')" \
  VAPID_PRIVATE_KEY="$(echo "$VAPID" | node -pe 'JSON.parse(require("fs").readFileSync(0)).privateKey')"
unset VAPID
```

Staging gets its own sign-in key and alert keys, so a staging session or
alert can never work on production.

### 2. Its storage (private, like production's)

```bash
az storage container-rm create --storage-account annapurnadocs -g $RG -n verification-docs-staging --public-access off --output none
az storage container-rm create --storage-account annapurnadocs -g $RG -n listing-photos-staging --public-access off --output none
PRINCIPAL=$(az webapp identity assign -g $RG -n $STG --query principalId -o tsv)
az role assignment create --assignee-object-id $PRINCIPAL --assignee-principal-type ServicePrincipal \
  --role "Storage Blob Data Contributor" \
  --scope $(az storage account show -n annapurnadocs -g $RG --query id -o tsv) --output none
```

The database firewall needs nothing: apps on one plan share outbound
addresses, and production's are already allowed.

### 3. Its address, api-staging.annapurna.my.id

```bash
az webapp show -g $RG -n $STG --query "{host:defaultHostName, txt:customDomainVerificationId}" -o table
```

In Hostinger DNS add:

- CNAME `api-staging` → the `host` shown above
- TXT `asuid.api-staging` → the `txt` shown above

Then, once the DNS has spread (a few minutes):

```bash
az webapp config hostname add -g $RG --webapp-name $STG --hostname api-staging.annapurna.my.id
THUMB=$(az webapp config ssl create -g $RG -n $STG --hostname api-staging.annapurna.my.id --query thumbprint -o tsv)
az webapp config ssl bind -g $RG -n $STG --certificate-thumbprint $THUMB --ssl-type SNI --output none
curl https://api-staging.annapurna.my.id/health   # {"ok":true,"store":"mongo",...} after the first deploy
```

### 4. The staging website, staging.annapurna.my.id

```bash
az staticwebapp create -n annapurna-web-staging -g $RG --sku Free --location eastasia --output none
az staticwebapp show -n annapurna-web-staging -g $RG --query defaultHostname -o tsv
```

In Hostinger DNS add CNAME `staging` → that address, then:

```bash
az staticwebapp hostname set -n annapurna-web-staging -g $RG --hostname staging.annapurna.my.id
```

### 5. Let GitHub deploy it

The deploy token goes straight from Azure into GitHub. With the GitHub CLI:

```bash
az staticwebapp secrets list -n annapurna-web-staging -g $RG --query properties.apiKey -o tsv \
  | gh secret set AZURE_STATIC_WEB_APPS_STAGING_TOKEN -R AVSHESHCHAUHAN/Annapurna-Food-Waste-Reduction
```

Without it, put the token in GitHub > Settings > Secrets and variables >
Actions > New repository secret, named `AZURE_STATIC_WEB_APPS_STAGING_TOKEN`.

Allow the existing deploy sign-in (the app whose id is in the
`AZURE_CLIENT_ID` secret) to deploy staging, from the GitHub environment
`staging` only:

```bash
CLIENT_ID=<the AZURE_CLIENT_ID value: Entra ID > App registrations, not secret>
az ad app federated-credential create --id $CLIENT_ID --parameters '{
  "name": "github-staging",
  "issuer": "https://token.actions.githubusercontent.com",
  "subject": "repo:AVSHESHCHAUHAN/Annapurna-Food-Waste-Reduction:environment:staging",
  "audiences": ["api://AzureADTokenExchange"]}'
az role assignment create --assignee $CLIENT_ID --role "Website Contributor" \
  --scope $(az webapp show -g $RG -n $STG --query id -o tsv) --output none
```

Last, switch it on: GitHub > Settings > Secrets and variables > Actions >
Variables > New repository variable `STAGING_WEBAPP_NAME` = the `$STG` name.
Then Actions > "Deploy staging" > Run workflow, or push to the work branch.

## Data

Staging starts empty and is never copied to or from production. To make
yourself an admin there, put your address in its `ADMIN_EMAILS` (step 1 copies
production's) and sign up on staging.
