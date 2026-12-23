# Respawn

Respawn is a full-stack gaming community where players publish game reviews, rate games, discover recommendations and interact with other players.

## Features

- Account registration, login, logout and password recovery
- Game reviews with 1–10 ratings, genre/platform tags and screenshot uploads
- Paginated community feed and a following-only feed
- Likes, comments, follows and public player profiles
- Editable avatars, biographies, platforms and favourite games
- Game, review and player search, rating/tag filters, and trending games
- In-app notifications with unread counts and read controls
- Persistent dark and light themes, responsive navigation and loading states

## Technology

| Layer | Technology |
| --- | --- |
| Frontend | React, React Router, Vite, Tailwind CSS, Lucide |
| Backend | Node.js, Express |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcryptjs, HTTP-only cookies |
| Images and email | Multer, Nodemailer |

## Run locally

Requirements are Node.js 20.19+ (Node 22 or 24 recommended), npm and a running MongoDB instance.

Open a terminal in the project root. On this computer that folder is:

```powershell
cd "D:\amit full stack project"
npm install
```

The project's root .env is already configured on this computer. For a fresh checkout, copy .env.example to .env and replace JWT_SECRET with a long random secret:

```powershell
Copy-Item .env.example .env
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Paste the generated value into JWT_SECRET in .env. The default database is mongodb://127.0.0.1:27017/respawn.

If MongoDB is installed as a service, start that service. If it is already running, use the existing instance. Otherwise, for the MongoDB 9.0 installation on this Windows computer, open a separate PowerShell terminal in the project root and run:

```powershell
New-Item -ItemType Directory -Force .data/mongodb
& "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe" --dbpath "$PWD\.data\mongodb" --bind_ip 127.0.0.1 --port 27017
```

Keep that MongoDB terminal open. In another project terminal run:

```powershell
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The frontend is served by Vite on port 5173 and the Express API uses port 4000. The Vite proxy forwards API requests to Express.

## Demo data

In a terminal with the development database running:

```powershell
npm run seed:demo
```

The seed creates four fictional players and ten sample game reviews, plus likes, comments, follows and notifications. Re-running it reuses the same seeded records.

Sign in using any of these demo usernames and the password RespawnDemo!2026:

| Username | Player |
| --- | --- |
| demo_mira | Mira Chen |
| demo_leo | Leo Park |
| demo_noor | Noor Ahmed |
| demo_kai | Kai Cooper |

The seed is intended for local development. It is disabled when NODE_ENV is production.

## Password recovery

Choose Forgot password on the sign-in page. A one-time reset link expires after 30 minutes, and resetting a password invalidates existing login sessions.

In local development with no SMTP server configured, Nodemailer writes messages as JSON files to .data/mail. Open the most recent message and copy the reset URL from its text field. The URL uses APP_URL, which defaults to http://localhost:5173.

To deliver real email, configure SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS and MAIL_FROM in .env. Also set APP_URL to the user-facing application URL. Never commit SMTP credentials or the JWT secret.

## Test and build

With MongoDB running:

```powershell
npm test
npm run build
npm audit
```

The automated regression suite exercises the real API using a temporary MongoDB database whose name begins with respawn_test_. It cleans up that database and its temporary mail files automatically.

For a local built preview stop the development process, then run:

```powershell
npm run build
npm start
```

Open [http://localhost:4000](http://localhost:4000). Express serves the built frontend and API from the same origin. Set APP_URL to http://localhost:4000 when using password recovery in this preview. A production deployment should configure HTTPS, SMTP, an externally managed database, and its own environment variables; secure cookies are enabled with NODE_ENV=production.

## Project structure

```text
src/
  frontend/
    main.jsx             Application routes and shell
    reviews.jsx          Feed, review details and editing
    players.jsx          Player directory and public profiles
    profile-editor.jsx   Profile editing and avatar uploads
    discovery.jsx        Search, filters and trending games
    social.jsx           Likes and discussion controls
    notifications.jsx    Notification inbox and unread badge
    api.js               Frontend API requests
    theme.jsx            Theme preference
    style.css            Responsive styles and theme tokens
  backend/
    index.js             Database connection and server startup
    app.js               Express application and route mounting
    auth.js              Registration, login and password recovery
    users.js             Player/profile/follow routes
    posts.js             Review/search/like/comment routes
    notifications.js     Notification listing and read controls
    user.js              User schema
    post.js              Review and embedded comment schema
    notification.js      Notification schema and event creation
    images.js            Shared image format detection
    mail.js              Email transport
scripts/
  seed-demo.js            Repeatable demo data
tests/
  integration.test.js     End-to-end API regression suite
```

## Data model

- **User** stores identity, password hash, avatar, biography, gaming preferences, followers and recovery credentials.
- **Post** stores author, game title, rating, review text, tags, optional screenshot, likes and embedded comments.
- **Notification** stores recipient, sender, type, linked review or comment, read status, timestamps and a unique event key.

Screenshots and avatars are stored with their corresponding MongoDB records. The upload limits are 5 MB for screenshots and 2 MB for avatars. PNG, JPEG and WebP are accepted. Deleting a review removes its screenshot and embedded comments.

## API overview

All endpoints are prefixed with /api. Social, profile and notification endpoints require authentication.

| Area | Endpoints |
| --- | --- |
| Health | GET /health |
| Auth | POST /auth/register, /auth/login, /auth/logout, /auth/forgot-password, /auth/reset-password; GET /auth/me |
| Reviews | GET/POST /posts; GET/PATCH/DELETE /posts/:id; GET /posts/:id/image |
| Social | PUT/DELETE /posts/:id/like; GET/POST /posts/:id/comments; DELETE /posts/:id/comments/:commentId |
| Players | GET /users, /users/:id, /users/:id/avatar; PATCH /users/me; PUT/DELETE /users/:id/follow |
| Discovery | GET /posts/trending; review filters on GET /posts; player-name search on GET /users |
| Notifications | GET /notifications, /notifications/unread-count; PATCH /notifications/:id/read, /notifications/read-all |

Trending games are ranked from reviews published in the last 30 days using review count plus likes and comments. The unread badge refreshes periodically and when navigating or returning to the browser window. Real-time private messaging remains an optional future enhancement.

## Demo link and notes

- Local demo: http://localhost:5173 (run the setup steps above).
- Hosted demo URL: [https://respawn-orcin.vercel.app](https://respawn-orcin.vercel.app).
- Private messaging is a future enhancement. SMTP credentials are required for real password-reset email delivery.

## Vercel deployment

The Vite frontend is served as static assets. /api routes are handled by the Node.js Vercel Function in api/index.js with a reused MongoDB connection. Configure MONGODB_URI for a hosted MongoDB database, JWT_SECRET as a production-only random secret and APP_URL as the deployed HTTPS URL in Vercel's environment settings. Configure SMTP when real password-reset mail is desired.

The hosted screenshot limit is 4 MB to fit the Vercel Functions request body limit. Local development continues to support 5 MB. The hosted database should be separate from your local computer's database.
