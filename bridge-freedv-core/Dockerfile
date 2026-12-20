FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl libcodec2-1.0 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-freedv-core /app/ninjaradio-freedv-core
RUN chmod +x /app/ninjaradio-freedv-core
EXPOSE 17100/udp 12358/tcp
CMD ["/app/ninjaradio-freedv-core"]
