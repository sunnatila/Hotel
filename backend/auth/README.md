# hotelos-auth

Authentication microservice for HotelOS — login, JWT issuance, refresh tokens
and user management.

## Endpoints

| Method | Path | Access |
|--------|------|--------|
| POST | `/api/auth/login` | public (rate limited: 5/min per IP) |
| POST | `/api/auth/refresh` | public (valid refresh token) |
| POST | `/api/auth/logout` | public (revokes refresh token) |
| GET  | `/api/auth/me` | any authenticated user |
| POST | `/api/auth/users` | admin |
| GET  | `/api/auth/users` | admin, manager |
| PATCH | `/api/auth/users/{id}` | admin |
| DELETE | `/api/auth/users/{id}` | admin (soft delete) |

## Tokens

* **Access token** — JWT, HS256, 1 hour TTL, claims `{sub, role, exp, iat, jti}`.
* **Refresh token** — random 256-bit value, stored hashed in Redis
  (`hotelos:refresh:{sha256}` → user id) with a 7-day TTL.

## ⚠️ WARNING — Change default passwords in production

On first start the service seeds these accounts **for development only**:

| Username | Password | Role |
|----------|----------|------|
| `admin` | `admin123` | admin |
| `receptionist` | `pass123` | receptionist |
| `cleaner` | `pass123` | housekeeping |
| `kitchen` | `pass123` | kitchen |
| `technician` | `pass123` | maintenance |
| `manager` | `pass123` | manager |

**These credentials are insecure. Change every default password before any
production deployment**, and set a strong `JWT_SECRET`.
