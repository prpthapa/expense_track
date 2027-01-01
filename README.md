# ExpenseTrack

A full-stack personal expense tracker built with **FastAPI**, **SQLAlchemy**, and a lightweight **HTML/CSS/JavaScript** frontend served directly by the API.

## Features

- **Expense management (CRUD)** — create, view, edit, delete, and search expenses by title.
- **Visibility tracking** — mark expenses as visible or hidden; dashboard stats show both total spending and visible totals.
- **Currency display in Rupees (`Rs.`)** — amounts are formatted with South Asian number grouping (`en-IN`).
- **User accounts & authentication** — register users with Argon2-hashed passwords and sign in with JWT access tokens.
- **Responsive web UI** — includes search, visibility filter pills (`All`, `Visible`, `Hidden`), sorting (date, amount, title), light/dark theme toggle, and configurable API base URL.
- **Interactive API docs** — automatic Swagger UI (`/docs`) and ReDoc (`/redoc`).

## Tech Stack

- **Backend:** FastAPI, SQLAlchemy 2, Pydantic 2, Uvicorn
- **Database:** Any SQLAlchemy-compatible database via `DATABASE_URL` (`psycopg` is included for PostgreSQL)
- **Auth & Security:** Argon2 (`argon2-cffi`), JWT (`python-jose`)
- **Frontend:** Vanilla HTML, CSS, and JavaScript (mounted at `/` by FastAPI)

## Project Structure

```text
expense_track/
├── app/
│   ├── core/
│   │   ├── db.py            # SQLAlchemy engine, session factory, and Base
│   │   ├── jwt_helper.py    # JWT creation and verification
│   │   └── security.py      # Argon2 password hashing and verification
│   ├── models/
│   │   ├── expense.py       # Expense ORM model (expenses table)
│   │   └── user.py          # User ORM model (users table)
│   ├── routers/
│   │   ├── auth.py          # Login endpoint (/auth)
│   │   ├── expense.py       # Expense CRUD & search endpoints (/expense)
│   │   └── user.py          # User management endpoints (/users)
│   ├── schemas/
│   │   ├── api_response.py  # Standard ApiResponse wrapper
│   │   ├── expense.py       # Expense request/response DTOs
│   │   └── user.py          # User and auth request/response DTOs
│   ├── services/
│   └── main.py              # FastAPI app, CORS, router wiring, static frontend
├── frontend/
│   ├── index.html           # App markup and modals
│   ├── styles.css           # Light/dark theme styles
│   └── app.js               # API client, state management, UI logic
└── requirements.txt
```

## Getting Started

### 1. Prerequisites

- Python 3.10+
- A database (e.g., PostgreSQL or SQLite)

### 2. Install dependencies

```bash
python -m venv .venv
source .venv/bin/activate   # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 3. Configure environment variables

Create a `.env` file in the project root with your `DATABASE_URL`:

```env
# Example PostgreSQL URL
DATABASE_URL=postgresql+psycopg://username:password@localhost:5432/expense_track

# Or for quick local testing with SQLite:
# DATABASE_URL=sqlite:///./expense_track.db
```

Tables (`expenses` and `users`) are created automatically on startup via `Base.metadata.create_all(bind=engine)`.

### 4. Run the application

```bash
uvicorn app.main:app --reload
```

- **Web App:** http://127.0.0.1:8000
- **Swagger UI:** http://127.0.0.1:8000/docs

## API Endpoints


### Auth (`/auth`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/auth/` | Login with `email` and `password`; returns `access_token` and `user` |

### Expenses (`/expense`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/expense/` | Create a new expense |
| `GET` | `/expense/` | Retrieve all expenses |
| `GET` | `/expense/{expense_id}` | Retrieve an expense by ID |
| `PUT` | `/expense/{expense_id}` | Update an expense by ID |
| `DELETE` | `/expense/{expense_id}` | Delete an expense by ID |
| `GET` | `/expense/search/{title}` | Case-insensitive search by title |

**Request body (`POST /expense/` and `PUT /expense/{expense_id}`):**

```json
{
  "title": "Groceries",
  "description": "Weekly supermarket run",
  "amount": 1250.5,
  "show": true
}
```

### Users (`/users`)

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/users/` | Create a new user (`username`, `email`, `password`) |
| `GET` | `/users/` | Retrieve all users |
| `GET` | `/users/{user_id}` | Retrieve a user by ID |
| `DELETE` | `/users/{user_id}` | Delete a user by ID |

### Response Format

Most endpoints return a standard `ApiResponse`:

```json
{
  "status": "success",
  "message": "Expense created successfully",
  "data": { ... }
}
```

`POST /auth/` returns `LoginResponse`:

```json
{
  "access_token": "<jwt-token>",
  "user": {
    "id": 1,
    "username": "alex",
    "email": "alex@example.com",
    "created_at": "2027-01-01T00:00:00"
  }
}
```

## Notes for Production

Before deploying publicly, consider:

- Moving `SECRET_KEY` in `app/core/jwt_helper.py` to an environment variable instead of hardcoding it.
- Adding a JWT verification dependency to protect `/expense` and `/users` endpoints (currently those routes do not enforce the bearer token on the server side).
- Restricting `allow_origins` in `app/main.py` CORS middleware instead of allowing `"*"`.
