# Manual Installation (without Docker)

This guide describes how to run HotelOS directly on your machine without
Docker. It covers **Windows**, **macOS** and **Linux**.

> If you just want to run the project, the Docker setup in [README.md](README.md)
> is far simpler. Use this guide only for native development.

---

## 1. Prerequisites

Install the following tools for your platform:

| Tool        | Version | Notes                          |
|-------------|---------|--------------------------------|
| Python      | 3.12+   | Backend runtime                |
| Node.js     | 20 LTS+ | Frontend runtime               |
| PostgreSQL  | 16      | Primary database               |
| Redis       | 7       | Cache and sessions             |
| RabbitMQ    | 3.13    | Message broker                 |
| Git         | latest  | Version control                |

### Windows

```powershell
# Using winget
winget install Python.Python.3.12
winget install OpenJS.NodeJS.LTS
winget install PostgreSQL.PostgreSQL.16
winget install Redis.Redis
winget install RabbitMQ.RabbitMQServer
```

Redis on Windows is best run via WSL2 or [Memurai](https://www.memurai.com/).

### macOS

```bash
# Using Homebrew
brew install python@3.12 node@20 postgresql@16 redis rabbitmq
brew services start postgresql@16
brew services start redis
brew services start rabbitmq
```

### Linux (Debian / Ubuntu)

```bash
sudo apt update
sudo apt install -y python3.12 python3.12-venv nodejs npm \
    postgresql-16 redis-server rabbitmq-server
sudo systemctl enable --now postgresql redis-server rabbitmq-server
```

---

## 2. Clone and configure

```bash
git clone https://github.com/your-org/hotelos.git
cd hotelos
cp .env.example .env
```

Edit `.env` and set host values to `localhost` (Docker hostnames such as
`postgres` or `redis` will not resolve outside Compose).

---

## 3. Database setup

Create the database and user:

```bash
# Run as the postgres superuser
psql -U postgres -c "CREATE DATABASE hotelos;"
psql -U postgres -c "CREATE USER hotelos WITH PASSWORD 'hotelos';"
psql -U postgres -c "GRANT ALL PRIVILEGES ON DATABASE hotelos TO hotelos;"
```

---

## 4. Backend

```bash
cd backend

# Create and activate a virtual environment
python -m venv .venv

# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# macOS / Linux
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Apply migrations and seed data
alembic upgrade head
python -m app.seed

# Start the API (default :8000)
uvicorn app.main:app --reload --port 8000
```

---

## 5. Frontend

In a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

The dev server runs on http://localhost:5173 and proxies API calls to the
backend on port 8000.

---

## 6. RabbitMQ management UI

The management plugin is enabled by default. Visit
http://localhost:15672 (default user `guest` / `guest`).

If the plugin is not enabled:

```bash
rabbitmq-plugins enable rabbitmq_management
```

---

## 7. Verify

| Component | Check                                            |
|-----------|--------------------------------------------------|
| Backend   | http://localhost:8000/api/health returns `ok`    |
| Frontend  | http://localhost:5173 loads the app              |
| Database  | `psql -U hotelos -d hotelos -c "\dt"` lists tables |

---

## Troubleshooting

- **`psql: connection refused`** — ensure PostgreSQL is running and listening
  on port 5432.
- **`Redis connection error`** — confirm Redis is started and `REDIS_URL` in
  `.env` points to `localhost`.
- **Migrations fail** — verify the database exists and credentials in `.env`
  match the user you created.
- **Port already in use** — change the port in `.env` or stop the conflicting
  process.
