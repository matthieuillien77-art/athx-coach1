# σθένος (sthénos)

« La force », en grec. App d'entraînement ATHX.

PWA perso (Next.js) pour préparer ATHX Paris (14 février 2027) et Madrid (mai 2027) :
programme jour par jour avec charges calculées, journal de séances, tests, import Strava,
et un coach IA (Claude) à qui tu dictes tes séances ou proposes tes idées.
Fonctionne hors ligne ; les données restent sur le téléphone et se synchronisent avec Supabase.

## Lancer en local

```bash
npm install
cp .env.example .env.local   # optionnel en local
npm run dev                  # http://localhost:3000
```

Sans aucune variable, l'app marche déjà : données stockées dans le navigateur, pas de mot de passe.

## Mise en ligne (≈ 20 min)

### 1. Supabase (sauvegarde)
1. Crée un projet sur supabase.com.
2. SQL Editor → colle le contenu de `supabase/schema.sql` → Run.
3. Project Settings → API : note l'URL du projet et la clé `service_role`.

### 2. GitHub + Vercel (hébergement)
1. Pousse ce dossier dans un dépôt GitHub privé.
2. Sur vercel.com : Add New → Project → importe le dépôt (Next.js est détecté tout seul).
3. Settings → Environment Variables, ajoute :
   - `APP_PASSWORD` : ton mot de passe d'accès
   - `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY`
   - `STRAVA_CLIENT_ID` et `STRAVA_CLIENT_SECRET` (étape 3)
   - `ANTHROPIC_API_KEY` : clé API créée sur platform.claude.com (coach IA)
4. Redeploy. Note ton adresse, par ex. `athx-coach.vercel.app`.

### 3. Strava
1. strava.com/settings/api → crée une application.
2. **Authorization Callback Domain** : ton domaine Vercel, sans https (ex. `athx-coach.vercel.app`).
   En local : `localhost`.
3. Copie le Client ID et le Client Secret dans Vercel, puis redeploy.
4. Dans l'app : Réglages → Connecter Strava. Puis Journal → Strava pour importer.

Astuce Garmin : active Garmin Connect → Strava, tes activités de montre arrivent ainsi dans l'app.

### 4. Installer sur le téléphone
- iPhone : ouvre l'adresse dans Safari → Partager → « Sur l'écran d'accueil ».
- Android : Chrome → menu → « Installer l'application ».

## Organisation du code

| Dossier | Rôle |
| --- | --- |
| `lib/program.ts` | Périodisation (9 blocs) et génération des séances jour par jour |
| `lib/tests.ts` | Les 11 tests de référence et leurs objectifs |
| `lib/calc.ts` | 1RM estimé (Epley), arrondis, montées de charges |
| `lib/store.ts` | Stockage local + synchro Supabase |
| `app/api/strava/*` | Connexion OAuth et import des activités |
| `app/api/coach` + `lib/coach-*` | Coach IA : prompt, formats de réponse, contexte envoyé |
| `app/api/sync` | Lecture / écriture Supabase côté serveur |
| `proxy.ts` | Protection par mot de passe |
| `public/sw.js` | Service worker (mode hors ligne) |

Modifier le programme = modifier `lib/program.ts`. Les charges se recalculent seules à partir des maxima.
