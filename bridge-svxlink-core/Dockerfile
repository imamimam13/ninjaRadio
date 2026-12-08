FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl libopus0 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-svx-core /app/ninjaradio-svx-core
RUN chmod +x /app/ninjaradio-svx-core
EXPOSE 12348/udp 12349
CMD ["/app/ninjaradio-svx-core"]
