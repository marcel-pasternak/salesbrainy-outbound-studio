FROM node:24-slim AS ui
WORKDIR /app
COPY build.mjs app.ts engine.ts ./
RUN node build.mjs

FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt uvicorn==0.39.0
COPY api ./api
COPY outbound ./outbound
COPY index.html style.css local.py ./
COPY --from=ui /app/*.js ./
USER 65534
EXPOSE 4173
CMD ["python", "-m", "uvicorn", "local:app", "--host", "0.0.0.0", "--port", "4173"]
