FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY service.py models.py retail.json playground.json ./
COPY gozcu ./gozcu
RUN mkdir /data && chown 65534 /data
ENV GOZCU_DB=/data/gozcu.sqlite3
USER 65534
CMD ["python","-m","uvicorn","service:app","--host","0.0.0.0"]
