# Food-Ordering-API

A simple food ordering backend built with FastAPI, SQLAlchemy, SQLite, and JWT authentication.

## Features

- **Menu management**: Public menu listing with `category` and `available` filters, plus admin-only CRUD endpoints.
- **User authentication**: Registration, OAuth2 password login with `bcrypt` password hashing, and bearer JWT tokens (`PyJWT`).
- **Order management**: Authenticated order placement with automatic total calculation, personal order history, and admin-only order status updates (`placed`, `preparing`, `delivered`, `cancelled`).
- **Starter seed data**: Automatically creates database tables, a starter admin account (`admin@food.com`), and initial menu items on startup if none exist.

## Project Structure

- `main.py` — FastAPI app, lifespan seeding, and route handlers
- `database.py` — SQLAlchemy engine, session factory, and `get_db` dependency
- `models.py` — ORM models (`MenuItem`, `User`, `Order`, `OrderItem`)
- `schemas.py` — Pydantic request/response schemas
- `auth.py` — Password hashing, JWT creation/verification, and role dependencies
- `test_api.py` — API tests using `pytest` and `TestClient`
- `requirements.txt` — Python dependencies

## Setup & Running Locally

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload
```

Open interactive API docs at `http://127.0.0.1:8000/docs`.

## Environment Variables

- `DATABASE_URL` — SQLAlchemy database URL (defaults to `sqlite:///./food.db`)
- `SECRET_KEY` — JWT signing secret (defaults to `dev-secret-change-me`; override in production)

## Running Tests

```powershell
pip install pytest httpx
pytest -v
```

## API Endpoints

- `GET /` — API welcome message
- `GET /menu`, `GET /menu/{item_id}` — List/filter or view menu items
- `POST /menu`, `PUT /menu/{item_id}`, `PATCH /menu/{item_id}`, `DELETE /menu/{item_id}` — Admin menu management
- `POST /auth/register`, `POST /auth/login`, `GET /users/me` — Registration, login, and current user profile
- `POST /orders`, `GET /orders/me`, `PATCH /orders/{order_id}/status` — Place orders, view your orders, and update status (admin)
