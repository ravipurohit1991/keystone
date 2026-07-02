# Keystone backend

FastAPI + SQLModel + SQLite service for Keystone. See the [repository README](../README.md)
for the full picture.

```bash
uv sync                                  # install dependencies into .venv
uv run uvicorn app.main:app --reload     # serve on http://localhost:8000
uv run pytest                            # run the test suite
```

Interactive API docs live at `http://localhost:8000/docs` while the server runs.

Configuration (all optional) is read from `KEYSTONE_*` environment variables or a `.env` file:

| Variable                | Default                  | Purpose                     |
| ----------------------- | ------------------------ | --------------------------- |
| `KEYSTONE_DATABASE_URL` | `sqlite:///./keystone.db` | SQLAlchemy database URL     |
| `KEYSTONE_CORS_ORIGINS` | localhost:5173 origins   | Allowed frontend origins    |
