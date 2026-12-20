FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-aprs-core /app/ninjaradio-aprs-core
RUN chmod +x /app/ninjaradio-aprs-core
EXPOSE 14580/tcp 12361/tcp
CMD ["/app/ninjaradio-aprs-core"]
