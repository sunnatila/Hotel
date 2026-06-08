# GitLab CI/CD secrets

Configure these in **Settings → CI/CD → Variables** before the first
pipeline run. Mark every credential **Masked** and **Protected** (so it
is only exposed on protected branches / tags).

| Key                     | Type     | Scope            | Used by                |
|-------------------------|----------|------------------|------------------------|
| `STAGING_HOST`          | Variable | Protected        | `deploy-staging`       |
| `STAGING_USER`          | Variable | Protected        | `deploy-staging`       |
| `SSH_PRIVATE_KEY`       | File     | Masked+Protected | `deploy-staging`       |
| `PROD_HOST`             | Variable | Protected        | `deploy-production`    |
| `PROD_USER`             | Variable | Protected        | `deploy-production`    |
| `SSH_PRIVATE_KEY_PROD`  | File     | Masked+Protected | `deploy-production`    |
| `POSTGRES_PASSWORD`     | Variable | Masked+Protected | runtime config         |
| `JWT_SECRET`            | Variable | Masked+Protected | runtime config         |

## Container Registry

Enable the GitLab Container Registry in **Settings → General → Visibility,
project features, permissions → Container Registry**.

Images are pushed to:

```
registry.gitlab.com/<group>/hotelos/<service>:<sha-or-tag>
```

`$CI_REGISTRY_USER`, `$CI_REGISTRY_PASSWORD`, `$CI_REGISTRY`, and
`$CI_REGISTRY_IMAGE` are injected automatically by GitLab — no manual setup.

## Auto-cleanup

Configure pipeline / job artifact retention at
**Settings → CI/CD → General pipelines → Auto-cancel redundant pipelines**
and **Job artifacts → Keep latest artifacts for active jobs**.

For the Container Registry, add a cleanup policy at **Settings → Packages
and registries → Container Registry → Cleanup policy** — e.g. keep the last
10 tags per image, drop everything older than 90 days, never delete tags
matching `^v\d+\.\d+\.\d+$`.

## docker-compose registry images

To run the deployed images against staging/prod, set `CI_REGISTRY_IMAGE` and
`TAG` in the host's `.env`, then reference them in `docker-compose.yml`:

```yaml
services:
  reception:
    image: ${CI_REGISTRY_IMAGE:-localhost}/reception:${TAG:-latest}
  # …same for housekeeping, room_service, maintenance, auth, ws_gateway,
  # frontend, frontend-guest
```
