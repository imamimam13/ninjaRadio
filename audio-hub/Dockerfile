FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-audio-core /app/ninjaradio-audio-core
RUN chmod +x /app/ninjaradio-audio-core
EXPOSE 8090 12360/udp
CMD ["/app/ninjaradio-audio-core"]
