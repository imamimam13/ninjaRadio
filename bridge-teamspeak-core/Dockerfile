FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl libopus0 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-ts3-core /app/ninjaradio-ts3-core
RUN chmod +x /app/ninjaradio-ts3-core
CMD ["/app/ninjaradio-ts3-core"]
