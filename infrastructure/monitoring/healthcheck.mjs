const url = process.env['HEALTHCHECK_URL'] ?? 'http://127.0.0.1:4000/api/v1/health/live';

fetch(url, { signal: AbortSignal.timeout(3000) })
  .then((res) => {
    if (!res.ok) {
      process.exit(1);
    }
    process.exit(0);
  })
  .catch(() => {
    process.exit(1);
  });
