# syntax=docker/dockerfile:1
# Local tests only. The MinIO Community release is built from the project's pinned source.
FROM golang:1.25.8-bookworm AS build
WORKDIR /source
ADD --checksum=sha256:45521908307306e925c98d629e1c17d78c8b72b6ee242b1bfb1409f7d8ee5841 https://codeload.github.com/minio/minio/tar.gz/9e49d5e7a648f00e26f2246f4dc28e6b07f8c84a /tmp/minio.tgz
RUN tar -xzf /tmp/minio.tgz --strip-components=1
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build \
    CGO_ENABLED=0 GOMAXPROCS=3 go build -buildvcs=false -mod=readonly -trimpath -ldflags='-s -w' -o /minio .
FROM debian:bookworm-slim
RUN mkdir -p /data /home/minio && chown 10001:10001 /data /home/minio
COPY --from=build /minio /usr/local/bin/minio
COPY --from=build /source/LICENSE /usr/share/doc/minio/LICENSE
ENV HOME=/home/minio
USER 10001:10001
ENTRYPOINT ["/usr/local/bin/minio"]
CMD ["server","--address",":9000","/data"]
