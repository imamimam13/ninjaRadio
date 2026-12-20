FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-asl-core /app/ninjaradio-asl-core
RUN chmod +x /app/ninjaradio-asl-core
EXPOSE 4569/udp 12359/tcp
CMD ["/app/ninjaradio-asl-core"]
