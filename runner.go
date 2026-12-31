package main

import (
	"archive/tar"
	"bytes"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"os/exec"
	"strings"
	"sync"
	"time"
)

const (
	maxCode     = 32 << 10
	maxOutput   = 64 << 10
	runnerImage = "gopher-quest:runner"
)

type result struct {
	OK          bool   `json:"ok"`
	Output      string `json:"output"`
	Explanation string `json:"explanation,omitempty"`
	Passed      int    `json:"passed"`
	Total       int    `json:"total"`
	XP          int    `json:"xp"`
}

func randomID() string {
	var b [24]byte
	rand.Read(b[:])
	return hex.EncodeToString(b[:])
}

type budget struct {
	sync.Mutex
	remaining int
	stop      context.CancelFunc
	exceeded  bool
}

type sink struct {
	limit *budget
	buf   bytes.Buffer
}

func (s *sink) Write(p []byte) (int, error) {
	b := s.limit
	b.Lock()
	defer b.Unlock()
	if len(p) > b.remaining {
		b.exceeded = true
		b.stop()
		return 0, errors.New("output limit")
	}
	b.remaining -= len(p)
	return s.buf.Write(p)
}

// No host volumes, shell interpolation, network fallback, or local Go invocation.
func execute(parent context.Context, l level, code, mode string) (result, error) {
	if len(code) > maxCode || (mode != "run" && mode != "test") {
		return result{}, errors.New("invalid submission")
	}
	var files bytes.Buffer
	tw := tar.NewWriter(&files)
	add := func(name, contents string) error {
		if err := tw.WriteHeader(&tar.Header{Name: name, Mode: 0600, Size: int64(len(contents))}); err != nil {
			return err
		}
		_, err := tw.Write([]byte(contents))
		return err
	}
	if err := add("main.go", code); err != nil {
		return result{}, err
	}
	if mode == "test" {
		if err := add("hidden_test.go", l.tests); err != nil {
			return result{}, err
		}
	}
	if err := tw.Close(); err != nil {
		return result{}, err
	}

	ctx, cancel := context.WithTimeout(parent, 20*time.Second)
	defer cancel()
	name := "quest-" + randomID()
	args := []string{"run", "--rm", "--pull=never", "--name", name, "-i", "--network=none", "--user=65534:65534",
		"--cap-drop=ALL", "--security-opt=no-new-privileges", "--read-only", "--tmpfs=/tmp:rw,exec,nosuid,nodev,size=512m,mode=1777",
		"--cpus=1", "--memory=768m", "--memory-swap=768m", "--pids-limit=96", "--ulimit=nofile=512:512", "--ulimit=fsize=33554432:33554432",
		"--log-driver=none", runnerImage, mode}
	if mode == "test" && l.Race {
		args = append(args, "-race")
	}
	cmd := exec.CommandContext(ctx, "docker", args...)
	cmd.WaitDelay = time.Second
	lim := &budget{remaining: maxOutput, stop: cancel}
	out, diagnostics := &sink{limit: lim}, &sink{limit: lim}
	cmd.Stdin, cmd.Stdout, cmd.Stderr = &files, out, diagnostics
	err := cmd.Run()
	if ctx.Err() != nil || lim.exceeded {
		// Killing the CLI alone can leave a container alive.
		cleanup, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		exec.CommandContext(cleanup, "docker", "rm", "-f", name).Run()
		if lim.exceeded {
			return result{Output: "Output exceeded 64 KiB. Check for a loop that prints too much."}, nil
		}
		return result{Output: "Time limit reached. Check that every loop can finish."}, nil
	}
	if err != nil && cmd.ProcessState != nil && cmd.ProcessState.ExitCode() == 124 {
		return result{Output: "Time limit reached. Check that every loop can finish."}, nil
	}
	if err != nil && (cmd.ProcessState == nil || cmd.ProcessState.ExitCode() >= 125 || cmd.ProcessState.ExitCode() < 0) {
		return result{}, fmt.Errorf("docker: %w: %.500s", err, diagnostics.buf.String())
	}
	if mode == "run" {
		output := out.buf.String() + diagnostics.buf.String()
		return result{OK: err == nil, Output: output, Explanation: explainFailure(err, output)}, nil
	}
	return grade(l, err, out.buf.Bytes(), diagnostics.buf.String()), nil
}

func grade(l level, runErr error, raw []byte, stderr string) result {
	r := result{Total: len(l.required)}
	passed := map[string]bool{}
	var output strings.Builder
	output.WriteString(stderr)
	for line := range bytes.Lines(raw) {
		var e struct{ Action, Test, Output string }
		if json.Unmarshal(line, &e) != nil {
			continue
		}
		switch e.Action {
		case "pass":
			passed[e.Test] = true
		case "build-output", "output":
			if !strings.HasPrefix(e.Output, "=== RUN") && !strings.HasPrefix(e.Output, "--- ") {
				output.WriteString(e.Output)
			}
		}
	}
	for _, test := range l.required {
		if passed[test] {
			r.Passed++
		}
	}
	r.OK = runErr == nil && passed[""] && r.Total > 0 && r.Passed == r.Total
	if !r.OK {
		r.Output = strings.TrimSpace(output.String())
		if r.Output == "" {
			r.Output = "Tests did not finish. Keep the starter function names and signatures."
		}
		r.Explanation = explainFailure(runErr, r.Output)
	}
	return r
}

func explainFailure(err error, msg string) string {
	if err == nil {
		return ""
	}
	for _, rule := range [][2]string{
		{"imported and not used", "Go rejects unused imports. Use the imported package or remove its import."},
		{"declared and not used", "A local variable must be read. Use its value or remove the declaration."},
		{"undefined:", "Go cannot find this name. Check capitalization, spelling and where you declared it."},
		{"no new variables", "Use = to change an existing variable. := needs at least one new name."},
		{"mismatched types", "The two values have different types. Convert one explicitly before combining them."},
		{"cannot use", "This value has the wrong type. Check the expected type and convert explicitly if needed."},
		{"missing return", "Every path through a function that promises a value must return one."},
		{"string not terminated", "Close the string with the same kind of quote you opened it with."},
		{"syntax error", "Go couldn't read this statement. Look for unmatched braces, parentheses or quotes on this line or the one before."},
		{"timed out", "Your code took too long. Check the loop condition and update step."},
		{"panic:", "The program stopped at runtime. Check the first main.go line in the stack trace."},
		{"hidden_test.go:", "Compare your result with the task. Keep the function name and parameters unchanged."},
	} {
		if strings.Contains(msg, rule[0]) {
			return rule[1]
		}
	}
	if strings.Contains(msg, "main.go:") {
		return "Look at the first main.go error. The two numbers after the filename give the line and column."
	}
	return ""
}
