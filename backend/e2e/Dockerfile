# End-to-end test runner for HotelOS.
#
# Runs pytest against the live stack (default: http://nginx/api) and writes
# a self-contained HTML report to /reports/report.html.

FROM python:3.12-slim

WORKDIR /e2e

RUN pip install --no-cache-dir \
    "pytest==8.3.3" \
    "pytest-asyncio==0.24.0" \
    "pytest-html==4.1.1" \
    "httpx==0.27.2"

COPY pytest.ini conftest.py test_scenarios.py ./

ENV API_BASE=http://nginx/api

CMD ["pytest", "-v", "--tb=short", \
     "--html=/reports/report.html", "--self-contained-html"]
