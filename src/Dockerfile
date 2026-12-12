# 年报星球 · 容器镜像
# 自带 tesseract 中文 OCR，Linux 服务器上图片识别也能用

FROM node:22-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-chi-sim \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY . .

ENV HOST=0.0.0.0
ENV PORT=3210

EXPOSE 3210

VOLUME ["/app/data"]

CMD ["node", "server.js"]
