# Stage 1: Build React frontend
FROM node:20-slim AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Stage 2: Python FastAPI + Scikit-learn ML + Built Frontend
FROM python:3.12-slim
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=7860

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r ./backend/requirements.txt

COPY backend/ ./backend/
COPY ml/ ./ml/
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

# Ensure writable storage directory for SQLite & uploads in Hugging Face Spaces
RUN mkdir -p /app/backend/storage/uploads /app/backend/storage/reports /app/backend/storage/vectors && \
    chmod -R 777 /app/backend/storage /app/ml

EXPOSE 7860

CMD ["python", "-m", "uvicorn", "app.main:app", "--app-dir", "backend", "--host", "0.0.0.0", "--port", "7860"]
