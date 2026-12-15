FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY ninjaradio-multidv-core /app/ninjaradio-multidv-core
RUN chmod +x /app/ninjaradio-multidv-core
EXPOSE 41000/udp 41400/udp 30051/udp 20001/udp 12357/tcp
CMD ["/app/ninjaradio-multidv-core"]
