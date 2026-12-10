## Vercel deployment

The repository includes a static web page (`index.html`) and a small Python serverless function at `/api` so Vercel projects that detect the Python `pyproject.toml` have a valid function entrypoint. The health endpoint returns `{"status":"ok"}`. If the Vercel project still reports a Python entrypoint error, set its Framework Preset to **Other** and redeploy from `main`.
