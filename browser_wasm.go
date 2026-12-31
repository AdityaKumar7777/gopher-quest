//go:build js && wasm

// Build with "go build browser_wasm.go" targeting js/wasm. Only the trusted
// interpreter is compiled. Submitted programs never become JavaScript.
package main

import (
	"bytes"
	"embed"
	"encoding/json"
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"go/types"
	"reflect"
	"strconv"
	"strings"
	"syscall/js"

	"github.com/traefik/yaegi/interp"
)

//go:embed levels/*/hidden.go.txt
var checks embed.FS

type result struct {
	OK          bool   `json:"ok"`
	Output      string `json:"output"`
	Explanation string `json:"explanation"`
	Passed      int    `json:"passed"`
	Total       int    `json:"total"`
}

type output struct {
	bytes.Buffer
	full bool
}

func (o *output) Write(p []byte) (int, error) {
	if o.Len()+len(p) > 65536 {
		o.full = true
		panic("output limit")
	}
	return o.Buffer.Write(p)
}

// Model only the small fmt surface provided by the browser interpreter.
type imports struct{}

func (imports) Import(path string) (*types.Package, error) {
	if path != "fmt" {
		return nil, fmt.Errorf("the browser edition supports only fmt")
	}
	fset := token.NewFileSet()
	stub, err := parser.ParseFile(fset, "fmt.go", `package fmt
func Print(...any)(int,error)
func Println(...any)(int,error)
func Printf(string,...any)(int,error)
func Sprint(...any) string
func Sprintln(...any) string
func Sprintf(string,...any) string`, 0)
	if err != nil {
		return nil, err
	}
	return new(types.Config).Check("fmt", fset, []*ast.File{stub}, nil)
}

func failure(msg string) result {
	hint := "Check the line and column in the first error."
	switch {
	case strings.Contains(msg, "not used"):
		hint = "Remove the unused import or variable, or use it in your code."
	case strings.Contains(msg, "undefined:"):
		hint = "Check spelling, capitalization and where you declared this name."
	case strings.Contains(msg, "missing return"):
		hint = "Return a value on every path through the function."
	case strings.Contains(msg, "expected"):
		hint = "Check for unmatched quotes, parentheses or braces."
	case strings.Contains(msg, "cannot use") || strings.Contains(msg, "mismatched"):
		hint = "Check the types on both sides. Convert values explicitly when needed."
	}
	return result{Output: msg, Explanation: hint}
}

// Extract World 1's simple input/output pairs from the same assertions used
// by Docker. Do not accept missing cases or silently skip unfamiliar tests.
type example struct{ call, want string }

func examples(id string) ([]example, error) {
	b, err := checks.ReadFile("levels/" + id + "/hidden.go.txt")
	if err != nil {
		return nil, err
	}
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, "tests.go", b, 0)
	if err != nil {
		return nil, err
	}
	source := func(x ast.Expr) string { return string(b[x.Pos()-1 : x.End()-1]) }
	var cases []example
	for _, d := range file.Decls {
		fn, ok := d.(*ast.FuncDecl)
		if !ok || !strings.HasPrefix(fn.Name.Name, "Test") {
			continue
		}
		var found int
		for _, stmt := range fn.Body.List {
			cond, ok := stmt.(*ast.IfStmt)
			if !ok {
				continue
			}
			a, ok := cond.Init.(*ast.AssignStmt)
			if !ok || len(a.Rhs) != 2 || source(a.Lhs[0]) != "got" || source(a.Lhs[1]) != "want" {
				continue
			}
			cases = append(cases, example{source(a.Rhs[0]), source(a.Rhs[1])})
			found++
		}
		if found != 1 {
			return nil, fmt.Errorf("unsupported test %s", fn.Name)
		}
	}
	if len(cases) == 0 {
		return nil, fmt.Errorf("missing tests")
	}
	return cases, nil
}

func run(src, id, mode string) (r result) {
	out := new(output)
	defer func() {
		if problem := recover(); problem != nil {
			r = result{Output: fmt.Sprintf("Program stopped: %.400v", problem)}
		}
		if out.full {
			r = result{Output: "Output exceeded 64 KiB. Check your loop."}
		}
	}()
	if len(src) > 32768 {
		return result{Output: "Use a Go file under 32 KiB."}
	}
	fset := token.NewFileSet()
	file, err := parser.ParseFile(fset, "main.go", src, 0)
	if err != nil {
		return failure(err.Error())
	}
	if file.Name.Name != "main" {
		return failure("Use package main for these missions.")
	}
	for _, imp := range file.Imports {
		if imp.Path.Value != `"fmt"` {
			return result{Output: "World 1 in the browser supports only import \"fmt\"."}
		}
	}
	conf := types.Config{Importer: imports{}}
	pkg, err := conf.Check("main", fset, []*ast.File{file}, nil)
	if err != nil {
		return failure(err.Error())
	}
	if pkg.Scope().Lookup("main") == nil {
		return failure("Expected a func main() entry point.")
	}
	var cases []example
	if mode == "test" {
		cases, err = examples(id)
		if err != nil {
			return result{Output: "No supported checks for this level."}
		}
		r.Total = len(cases)
		// Function missions grade the requested function, not the example main.
		if cases[0].call != "string(data)" {
			for _, decl := range file.Decls {
				if fn, ok := decl.(*ast.FuncDecl); ok && fn.Recv == nil && fn.Name.Name == "main" {
					at := fset.Position(fn.Name.Pos()).Offset
					src = src[:at] + "questExample" + src[at+4:]
				}
			}
		}
	}
	i := interp.New(interp.Options{Stdout: out, Stderr: out, Stdin: strings.NewReader("")})
	err = i.Use(interp.Exports{"fmt/fmt": {
		"Sprint": reflect.ValueOf(fmt.Sprint), "Sprintf": reflect.ValueOf(fmt.Sprintf), "Sprintln": reflect.ValueOf(fmt.Sprintln),
	}})
	if err != nil {
		return failure(err.Error())
	}
	if _, err = i.Eval(src); err != nil {
		return failure(err.Error())
	}
	if mode == "run" {
		return result{OK: true, Output: out.String()}
	}
	for _, tc := range cases {
		var actual any
		if tc.call == "string(data)" {
			actual = out.String()
		} else {
			v, err := i.Eval(tc.call)
			if err != nil {
				return failure(err.Error())
			}
			actual = v.Interface()
		}
		var want any
		switch tc.want[0] {
		case '"':
			want, err = strconv.Unquote(tc.want)
		default:
			if strings.Contains(tc.want, ".") {
				want, err = strconv.ParseFloat(tc.want, 64)
			} else {
				want, err = strconv.Atoi(tc.want)
			}
		}
		if err != nil {
			return result{Output: "Invalid test data."}
		}
		if reflect.DeepEqual(actual, want) {
			r.Passed++
		} else if r.Output == "" {
			name := tc.call
			if name == "string(data)" {
				name = "Your program"
			}
			r.Output = fmt.Sprintf("%s returned %#v, want %#v", name, actual, want)
		}
	}
	r.OK = r.Passed == r.Total && r.Total > 0
	return r
}

func main() {
	req := js.Global().Get("questRequest")
	reply := run(req.Get("code").String(), req.Get("id").String(), req.Get("mode").String())
	b, _ := json.Marshal(reply)
	js.Global().Set("questResponse", string(b))
}
