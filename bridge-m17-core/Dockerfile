FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl libcodec2-1.0 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-m17-core /app/ninjaradio-m17-core
RUN chmod +x /app/ninjaradio-m17-core
EXPOSE 17000/udp 12355/tcp
CMD ["/app/ninjaradio-m17-core"]
