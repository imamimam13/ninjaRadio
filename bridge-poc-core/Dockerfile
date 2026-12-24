FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl libopus0 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-poc-core /app/ninjaradio-poc-core
RUN chmod +x /app/ninjaradio-poc-core
EXPOSE 12362/tcp
CMD ["/app/ninjaradio-poc-core"]
