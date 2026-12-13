FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-ysf-core /app/ninjaradio-ysf-core
RUN chmod +x /app/ninjaradio-ysf-core
EXPOSE 42000/udp 12356/tcp
CMD ["/app/ninjaradio-ysf-core"]
