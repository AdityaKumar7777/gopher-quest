FROM golang:1.26-bookworm
ENV HOME=/tmp GOCACHE=/tmp/cache GOPROXY=off GOSUMDB=off GOTOOLCHAIN=local GO111MODULE=off GOMAXPROCS=2
# Only trusted standard library dependencies are precompiled. Each run gets a fresh copy.
RUN GOCACHE=/opt/cache go build testing fmt os io strings && \
    GOCACHE=/opt/cache go build -race testing fmt os io strings && \
    chmod -R a+rX /opt/cache
COPY --chmod=0555 sandbox/entry.sh /usr/local/bin/quest
USER 65534:65534
WORKDIR /tmp
ENTRYPOINT ["/usr/local/bin/quest"]
