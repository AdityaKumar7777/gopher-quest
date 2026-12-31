package main

import (
	"encoding/json"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"strings"
)

type warmup struct {
	Code        string   `json:"code"`
	Choices     []string `json:"choices"`
	Answer      int      `json:"answer"`
	Explanation string   `json:"explanation"`
}

type level struct {
	ID      string `json:"id"`
	Title   string `json:"title"`
	Story   string `json:"story"`
	XP      int    `json:"xp"`
	Topic   string `json:"topic"`
	Concept string `json:"concept"`
	Example string `json:"example"`
	Output  string `json:"output"`
	Warmup  warmup `json:"warmup"`
	Task    string `json:"task"`
	Starter string `json:"starter"`
	Race    bool   `json:"race"`
	// Never serialize grading material to the browser.
	tests, solution string
	required        []string
}

func loadLevels(root string) ([]level, error) {
	paths, err := filepath.Glob(filepath.Join(root, "*", "level.json"))
	if err != nil || len(paths) == 0 {
		return nil, fmt.Errorf("no levels found in %s", root)
	}
	var levels []level
	for _, path := range paths {
		dir := filepath.Dir(path)
		read := func(name string) string {
			if err != nil {
				return ""
			}
			var b []byte
			b, err = os.ReadFile(filepath.Join(dir, name))
			return string(b)
		}
		var l level
		metadata := read("level.json")
		if err != nil {
			return nil, err
		}
		if err = json.Unmarshal([]byte(metadata), &l); err != nil {
			return nil, fmt.Errorf("%s: %w", path, err)
		}
		l.ID = filepath.Base(dir)
		l.tests = read("hidden.go.txt")
		l.solution = read("solution.go.txt")
		if err != nil {
			return nil, err
		}
		w := l.Warmup
		if l.XP <= 0 || len(strings.Fields(l.Concept)) >= 150 || len(w.Choices) < 2 || w.Answer < 0 || w.Answer >= len(w.Choices) || l.Starter == l.solution {
			return nil, fmt.Errorf("invalid level: %s", path)
		}
		for _, s := range []string{l.Title, l.Story, l.Topic, l.Concept, l.Example, l.Output, l.Task, l.Starter, l.solution, w.Code, w.Explanation} {
			if strings.TrimSpace(s) == "" {
				return nil, fmt.Errorf("missing level content: %s", path)
			}
		}
		// Require a real pass event for every top-level test, including on replays.
		f, err := parser.ParseFile(token.NewFileSet(), "hidden_test.go", l.tests, 0)
		if err != nil {
			return nil, err
		}
		for _, d := range f.Decls {
			if fn, ok := d.(*ast.FuncDecl); ok && fn.Recv == nil && strings.HasPrefix(fn.Name.Name, "Test") {
				l.required = append(l.required, fn.Name.Name)
			}
		}
		if len(l.required) == 0 {
			return nil, fmt.Errorf("no tests: %s", path)
		}
		levels = append(levels, l)
	}
	return levels, nil
}
