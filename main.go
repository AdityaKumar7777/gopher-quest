package main

import (
	"context"
	"database/sql"
	"encoding/hex"
	"encoding/json"
	"flag"
	_ "github.com/mattn/go-sqlite3"
	"log"
	"net/http"
	"strings"
	"time"
)

type game struct {
	db     *sql.DB
	levels []level
	slots  chan struct{}
	run    func(context.Context, level, string, string) (result, error)
}

type progress struct {
	Code string `json:"code"`
	Done bool   `json:"done"`
}

func openGame(path string, levels []level) (*game, error) {
	db, err := sql.Open("sqlite3", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	_, err = db.Exec(`CREATE TABLE IF NOT EXISTS progress (
 player TEXT NOT NULL, level TEXT NOT NULL, code TEXT NOT NULL,
 done INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(player,level))`)
	if err != nil {
		db.Close()
		return nil, err
	}
	return &game{db, levels, make(chan struct{}, 2), execute}, nil
}

func reply(w http.ResponseWriter, v any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}
func (g *game) serve(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	c, err := r.Cookie("quest")
	if err != nil || !validID(c.Value) {
		if r.Method != "GET" {
			http.Error(w, "Session expired. Reload to reconnect.", 401)
			return
		}
		c = &http.Cookie{Name: "quest", Value: randomID(), Path: "/", HttpOnly: true, SameSite: http.SameSiteStrictMode, Secure: r.TLS != nil, MaxAge: 31536000}
		http.SetCookie(w, c)
	}
	player := c.Value
	rows, err := g.db.QueryContext(r.Context(), "SELECT level,code,done FROM progress WHERE player=?", player)
	if err != nil {
		http.Error(w, "Could not read your progress.", 500)
		return
	}
	defer rows.Close()
	saved := map[string]progress{}
	for rows.Next() {
		var p progress
		var id string
		if err := rows.Scan(&id, &p.Code, &p.Done); err != nil {
			http.Error(w, "Could not load a draft.", 500)
			return
		}
		saved[id] = p
	}
	if rows.Err() != nil {
		http.Error(w, "Could not load your progress.", 500)
		return
	}
	if r.Method == "GET" {
		reply(w, map[string]any{"levels": g.levels, "saved": saved})
		return
	}
	var input struct {
		Code *string `json:"code"`
	}
	if !strings.HasPrefix(r.Header.Get("Content-Type"), "application/json") || json.NewDecoder(http.MaxBytesReader(w, r.Body, 200<<10)).Decode(&input) != nil || input.Code == nil || len(*input.Code) > maxCode {
		http.Error(w, "Send a Go file of up to 32 KiB.", 400)
		return
	}
	for _, l := range g.levels {
		if l.ID == r.PathValue("id") {
			g.submit(w, r, player, l, *input.Code)
			return
		}
		if !saved[l.ID].Done {
			http.Error(w, "Finish the previous level to unlock this one.", 403)
			return
		}
	}
	http.NotFound(w, r)
}

func validID(s string) bool {
	_, err := hex.DecodeString(s)
	return len(s) == 48 && err == nil
}

func (g *game) submit(w http.ResponseWriter, r *http.Request, player string, l level, code string) {
	mode := r.PathValue("mode")
	if mode != "save" && mode != "run" && mode != "test" {
		http.NotFound(w, r)
		return
	}
	_, err := g.db.ExecContext(r.Context(), `INSERT INTO progress(player,level,code) VALUES (?,?,?)
 ON CONFLICT(player,level) DO UPDATE SET code=excluded.code`, player, l.ID, code)
	if err != nil {
		http.Error(w, "Could not save your draft.", 500)
		return
	}
	if mode == "save" {
		w.WriteHeader(204)
		return
	}
	select {
	case g.slots <- struct{}{}:
		defer func() { <-g.slots }()
	default:
		http.Error(w, "Both runners are busy. Try again in a moment.", 429)
		return
	}
	res, err := g.run(r.Context(), l, code, mode)
	if err != nil {
		log.Print(err)
		http.Error(w, "Sandbox unavailable. Check Docker, the runner image and cgroup v2 limits. Your code is saved.", 503)
		return
	}
	if res.OK && mode == "test" {
		// A single conditional write makes retries and concurrent solves idempotent.
		change, err := g.db.Exec(`UPDATE progress SET done=1 WHERE player=? AND level=? AND done=0`, player, l.ID)
		if err != nil {
			http.Error(w, "Could not record completion. Run tests again.", 500)
			return
		}
		if n, _ := change.RowsAffected(); n == 1 {
			res.XP = l.XP
		}
	}
	reply(w, res)
}

func (g *game) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/game", g.serve)
	mux.HandleFunc("POST /api/levels/{id}/{mode}", g.serve)
	mux.Handle("GET /", http.FileServer(http.Dir("web/dist")))
	return http.NewCrossOriginProtection().Handler(mux)
}

func main() {
	addr := flag.String("addr", "127.0.0.1:3000", "listen address")
	db := flag.String("db", "quest.db", "SQLite file")
	flag.Parse()
	levels, err := loadLevels("levels")
	if err != nil {
		log.Fatal(err)
	}
	g, err := openGame(*db, levels)
	if err != nil {
		log.Fatal(err)
	}
	defer g.db.Close()
	log.Printf("Gopher Quest listening on %s", *addr)
	s := http.Server{Addr: *addr, Handler: g.routes(), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 35 * time.Second, IdleTimeout: 60 * time.Second}
	log.Fatal(s.ListenAndServe())
}
