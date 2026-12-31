FROM golang:1.26-bookworm
ENV HOME=/tmp GOCACHE=/tmp/cache GOPROXY=off GOSUMDB=off GOTOOLCHAIN=local GO111MODULE=off GOMAXPROCS=2
# Precompile the test harness and its standard library dependencies. Never
# reuse a writable cache between submissions or put level material in the image.
RUN printf 'package main\nimport ("testing"; "fmt")\nfunc TestWarm(t *testing.T) { fmt.Println("warm") }\n' >/tmp/warm_test.go && \
    GOCACHE=/opt/cache go test -vet=off -count=1 /tmp/warm_test.go && \
    GOCACHE=/opt/cache go test -race -vet=off -count=1 /tmp/warm_test.go && \
    chmod -R a+rX /opt/cache
COPY --chmod=0555 sandbox/entry.sh /usr/local/bin/quest
USER 65534:65534
ENTRYPOINT ["/usr/local/bin/quest"]
