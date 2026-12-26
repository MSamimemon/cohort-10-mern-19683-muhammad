# cohort-10-mern-19683-muhammad
Cohort 10 — MERN (NodeJS+ReactJS) assignment for Muhammad Sami 


---

## Foolscap Notes

A private, rich-text notes app. React + Three.js frontend, Node/Express backend, MySQL.

## Features
- Sign up, log in, log out (JWT, bcrypt). Notes are private to their owner.
- Create, edit, delete notes with a rich-text editor. Search, sort, export to / import from JSON.
- Real-time updates with Socket.IO (open two tabs to see it).
- Pino logging (requests, responses, user actions) and a global error-handling middleware.
- Mocha/Chai (backend) and Jest (frontend) unit tests; SonarQube configuration.
- 3D landing page: an open ledger, card file, inkwell, gears and padlock. Hover or click them, and scroll to fly the camera between sections.

## Run it (Windows, step by step)
1. **Database.** Open MySQL Workbench, connect to your local server as an administrator, and run all of `backend/schema.sql`.
   Then open `backend/db/create-app-user.sql`, replace the password, and run it. It creates the restricted
   `notes_app` account that the API uses (root is only for installing the schema).
2. **Backend settings.** In the `backend` folder copy `.env.example` to `.env`, then open `.env` and set
   `DB_USER=notes_app`, `DB_PASSWORD` to that account's password and `JWT_SECRET` to a long random text
   (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` makes one).
   Without this file the login cannot work.
3. **Install, once each** (let both installs finish, do not press Ctrl+C):
   ```powershell
   cd backend ; npm install
   cd ../frontend ; npm install
   ```
4. **Check the setup.** From `backend`, run `npm run check`. It must print `OK` lines only.
5. **Start both servers, in two terminals:**
   ```powershell
   cd backend ; npm run dev      # prints: API listening on port 5000
   cd frontend ; npm run dev     # then open http://localhost:5173
   ```
Open the **frontend** address (5173), not 5000. The backend must be running before you log in.

## If login or notes do not work
| What you see | Fix |
|---|---|
| "Cannot reach the server" | The backend is not running. Start it with `npm run dev` in `backend`. |
| `npm run check` says `.env does not exist` | Copy `.env.example` to `.env` and fill in `DB_PASSWORD`. |
| `check` says MySQL rejected the password | Fix `DB_USER` and `DB_PASSWORD` in `backend/.env` (the `notes_app` account), then restart the backend. |
| `check` says a foreign key is missing | Run the repair SQL it prints. It deletes notes that have no owner, then adds the key. |
| `check` says a table or column is missing | Run `backend/schema.sql`. If you created `users` by hand, rename `pass_hash` to `password_hash`. |
| "Something went wrong on our side" | The real reason is printed in the backend terminal. |
| After editing `.env` nothing changes | Stop the backend (Ctrl+C) and run `npm run dev` again. |

## Tests
```bash
cd backend && npm test     # Mocha / Chai (38 tests)
cd frontend && npm test    # Jest (25 tests)
```

## API (all under /api)
POST /auth/signup, POST /auth/login, GET /users/me,
GET /notes?search=&sort=newest|oldest|title, POST /notes, GET|PUT|DELETE /notes/:id,
GET /notes/export, POST /notes/import.

## SonarQube
```bash
(cd backend && npm run coverage) && (cd frontend && npm run coverage)
npx sonarqube-scanner -Dsonar.host.url=http://localhost:9000 -Dsonar.token=<token>
```

## Branching strategy
- `main`: production-ready code. `develop`: integration branch with the latest development changes.
- New work: `feature/backend/<name>` or `feature/frontend/<name>`, created from `develop`.
- Fixes: `bugfix/backend/<name>` or `bugfix/frontend/<name>`.
- Every change reaches `develop` through a pull request with a description and at least one review.
  `develop` is merged into `main` through a release pull request.
