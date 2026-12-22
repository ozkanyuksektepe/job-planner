package web

import (
	"net"
	"net/http"
)

// Guard keeps other websites open in the user's browser away from the local server, which has no login.
//
// The Host check stops DNS rebinding (a site pointing its own name at 127.0.0.1 to read
// responses); CrossOriginProtection stops other origins from sending changes; the frame
// header stops a page from embedding the app and tricking clicks into it.
func Guard(next http.Handler) http.Handler {
	next = http.NewCrossOriginProtection().Handler(next)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !loopbackHost(r.Host) {
			http.Error(w, "forbidden host", http.StatusForbidden)
			return
		}
		w.Header().Set("X-Frame-Options", "DENY")
		next.ServeHTTP(w, r)
	})
}

func loopbackHost(hostport string) bool {
	host, _, err := net.SplitHostPort(hostport)
	if err != nil {
		host = hostport
	}
	switch host {
	case "localhost", "127.0.0.1", "::1", "[::1]":
		return true
	}
	return false
}
