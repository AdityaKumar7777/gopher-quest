package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"go/parser"
	"go/token"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func catalog(t *testing.T) []level {
	t.Helper()
	levels, err := loadLevels("levels")
	if err != nil {
		t.Fatal(err)
	}
	return levels
}

func TestCatalog(t *testing.T) {
	ls := catalog(t)
	if len(ls) < 6 {
		t.Fatal("incomplete world")
	}
	for _, l := range ls {
		for _, code := range []string{l.Starter, l.solution} {
			if _, err := parser.ParseFile(token.NewFileSet(), "main.go", code, 0); err != nil {
				t.Fatal(l.ID, err)
			}
		}
		body, _ := json.Marshal(l)
		if strings.Contains(string(body), l.required[0]) || strings.Contains(string(body), "solution") {
			t.Fatal("leaked grading data")
		}
	}
}

func TestSessionAndProgress(t *testing.T) {
	ls := catalog(t)
	path := filepath.Join(t.TempDir(), "game.db")
	open := func() *game {
		g, err := openGame(path, ls)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { g.db.Close() })
		return g
	}
	g := open()
	var cookie *http.Cookie
	request := func(url string, status int) *httptest.ResponseRecorder {
		t.Helper()
		method := "POST"
		if url == "game" {
			method = "GET"
		}
		r := httptest.NewRequest(method, "/api/"+url, strings.NewReader(`{"code":"draft"}`))
		r.Header.Set("Content-Type", "application/json")
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		g.routes().ServeHTTP(w, r)
		if w.Code != status {
			t.Fatalf("%s got %d: %s", url, w.Code, w.Body.String())
		}
		return w
	}
	cookie = request("game", 200).Result().Cookies()[0]
	first, second := "levels/"+ls[0].ID+"/", "levels/"+ls[1].ID+"/"
	request(second+"save", 403)
	request(first+"save", 204)
	g.db.Close()
	g = open()
	if !strings.Contains(request("game", 200).Body.String(), `"code":"draft","done":false`) {
		t.Fatal("draft lost")
	}
	// Exercise persistence independently of Docker. No submitted source is executed here.
	outcome := result{}
	g.run = func(context.Context, level, string, string) (result, error) { return outcome, nil }
	request(first+"test", 200)
	request(second+"save", 403)
	outcome.OK = true
	request(first+"run", 200)
	request(second+"save", 403)
	for _, want := range []int{ls[0].XP, 0} {
		var got result
		if json.Unmarshal(request(first+"test", 200).Body.Bytes(), &got) != nil || got.XP != want {
			t.Fatal("incorrect XP", got)
		}
	}
	request(second+"save", 204)
	cookie = nil
	if strings.Contains(request("game", 200).Body.String(), "draft") {
		t.Fatal("progress crossed sessions")
	}
}

func TestOutputBound(t *testing.T) {
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	b := &budget{remaining: 16, stop: cancel}
	s := sink{limit: b}
	s.Write(bytes.Repeat([]byte("x"), 17))
	if ctx.Err() == nil || !b.exceeded || s.buf.Len() > 16 {
		t.Fatal("output not bounded")
	}
}

func TestIncompleteGrade(t *testing.T) {
	l := catalog(t)[0]
	if grade(l, nil, []byte(`{"Action":"pass"}`), "").OK {
		t.Fatal("missing test accepted")
	}
	if explainFailure(errors.New("build"), "main.go:4:1: undefined: x") == "" {
		t.Fatal("no explanation")
	}
}

// Opt-in only. These are real invocations of the production Docker runner.
func TestDocker(t *testing.T) {
	if os.Getenv("QUEST_DOCKER") != "1" {
		t.Skip("set QUEST_DOCKER=1 after building the image")
	}
	ls := catalog(t)
	for _, l := range ls {
		t.Run(l.ID, func(t *testing.T) {
			for _, tc := range []struct {
				code string
				want bool
			}{{l.solution, true}, {l.Starter, false}} {
				got, err := execute(t.Context(), l, tc.code, "test")
				if err != nil || got.OK != tc.want || got.Total != len(l.required) || (!tc.want && !strings.Contains(got.Output, "want")) {
					t.Fatalf("want pass=%t, got %+v, error %v", tc.want, got, err)
				}
			}
		})
	}
	l := ls[0]
	l.Race = true
	if got, err := execute(t.Context(), l, l.solution, "test"); err != nil || !got.OK {
		t.Errorf("race: %+v %v", got, err)
	}
	if got, err := execute(t.Context(), l, l.solution, "run"); err != nil || !got.OK || got.Output != l.Title+"\n" {
		t.Errorf("run: %+v %v", got, err)
	}
	if got, err := execute(t.Context(), l, "package main\nfunc main(){unknown()}", "test"); err != nil || got.OK || !strings.Contains(got.Explanation, "cannot find") {
		t.Errorf("compile: %+v %v", got, err)
	}
	if got, err := execute(t.Context(), l, "package main\nfunc main(){for{println(123456789)}}", "run"); err != nil || got.OK || !strings.Contains(got.Output, "64 KiB") {
		t.Errorf("limit: %+v %v", got, err)
	}
	t.Run("isolation", func(t *testing.T) {
		// Observe the container from a real submission without contacting any host.
		const probe = `package main
import ("fmt"; "os")
func main() {
  interfaces, err := os.ReadDir("/sys/class/net")
  if err != nil || len(interfaces) != 1 || interfaces[0].Name() != "lo" { panic("expected only loopback") }
  if os.Getuid() != 65534 || os.Getgid() != 65534 { panic("unexpected uid or gid") }
  for name, want := range map[string]string{
    "cpu.max": "100000 100000\n", "memory.max": "805306368\n", "pids.max": "96\n",
  } {
    data, err := os.ReadFile("/sys/fs/cgroup/"+name)
    if err != nil || string(data) != want { panic(name) }
  }
  if _, err := os.Stat("/var/run/docker.sock"); !os.IsNotExist(err) { panic("Docker socket accessible") }
  fmt.Println("isolated")
}`
		if got, err := execute(t.Context(), l, probe, "run"); err != nil || !got.OK || got.Output != "isolated\n" {
			t.Fatalf("isolation: %+v %v", got, err)
		}
	})
	t.Run("timeout", func(t *testing.T) {
		got, err := execute(t.Context(), l, "package main\nfunc main(){for{}}", "run")
		if err != nil || got.OK || !strings.Contains(got.Output, "Time limit") {
			t.Fatalf("timeout: %+v %v", got, err)
		}
	})
}
