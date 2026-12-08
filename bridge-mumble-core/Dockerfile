FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl libopus0 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-mumble-core /app/ninjaradio-mumble-core
RUN chmod +x /app/ninjaradio-mumble-core
EXPOSE 12346/udp 12347
CMD ["/app/ninjaradio-mumble-core"]
