FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl libstdc++6 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY libopendmr.so /usr/local/lib/libopendmr.so
COPY libmbe-neo.so /usr/local/lib/libmbe-neo.so
RUN ldconfig
COPY ninjaradio-multidv-core /app/ninjaradio-multidv-core
COPY vocoder_plugin.linux.x86_64 /app/vocoder_plugin.linux.x86_64
RUN chmod +x /app/ninjaradio-multidv-core
EXPOSE 41000/udp 41400/udp 30051/udp 20001/udp 12357/tcp
CMD ["/app/ninjaradio-multidv-core"]
