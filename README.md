# FruitTester

React + TypeScript frontend with a FastAPI API and a custom six-class CNN.

## Backend

Run from `backend` with a working Python installation:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -c "import tensorflow as tf; print(tf.__version__)"
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

If an existing `.venv` points to an interpreter that no longer exists, rename it as a backup and recreate it with the installed Python interpreter first.

The API loads `models/fruit_model.keras` and `models/metadata.json` once per server process. Startup fails if the model is missing or incompatible. The supplied metadata records TensorFlow 2.21.0; dependencies remain unpinned until local model loading is verified.

- `GET /`: model name, readiness, version, and classes.
- `POST /api/analyze`: multipart field `image`; returns `fruit`, `quality`, and `confidence`.
- Interactive API docs: http://127.0.0.1:8000/docs

Images must be JPEG, PNG, or WebP, at most 5 MiB, at most 6000 pixels per side, and at most 20 million pixels. Preprocessing applies EXIF orientation, RGB conversion, and bilinear resizing to the metadata input shape. Pixel values remain in the 0-255 range because normalization is embedded in the CNN. Decode and inference work runs in a worker thread; concurrent model calls are serialized.

Set `ALLOWED_ORIGINS` to a comma-separated list of frontend origins if deploying elsewhere.

## Frontend

Run from the project root:

```powershell
npm install
npm run dev
```

Copy `.env.example` to `.env.local` to configure `VITE_API_URL`. It defaults to `http://127.0.0.1:8000`. Restart Vite after changing environment variables; production values are set at build time.

Choose a camera capture or upload, preview the image, then select Analyze. Verify with several real fruit photographs that results change. The classifier supports fresh/rotten apples, bananas, and oranges.

```powershell
npm run build
npm run lint
```

`backend/train.py` is the legacy random-forest training script, not the training source for the supplied CNN. It is no longer imported by the API; running it separately requires scikit-learn and joblib.
