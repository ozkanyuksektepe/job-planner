package web

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestGuard(t *testing.T) {
	h := Guard(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {}))
	tests := []struct {
		name, method, host string
		headers            map[string]string
		want               int
	}{
		{"own page reads", "GET", "127.0.0.1:48620", nil, 200},
		{"own page writes", "POST", "127.0.0.1:48620", map[string]string{"Origin": "http://127.0.0.1:48620", "Sec-Fetch-Site": "same-origin"}, 200},
		{"own page writes, no fetch metadata", "POST", "127.0.0.1:48620", map[string]string{"Origin": "http://127.0.0.1:48620"}, 200},
		{"vite proxy", "PATCH", "127.0.0.1:8080", map[string]string{"Origin": "http://localhost:5173", "Sec-Fetch-Site": "same-origin"}, 200},
		{"command line", "POST", "localhost:8080", nil, 200},
		{"other site writes", "POST", "127.0.0.1:48620", map[string]string{"Origin": "https://evil.example", "Sec-Fetch-Site": "cross-site"}, 403},
		{"other site writes, no fetch metadata", "POST", "127.0.0.1:48620", map[string]string{"Origin": "https://evil.example"}, 403},
		{"other local port writes", "POST", "localhost:8080", map[string]string{"Origin": "http://localhost:3000", "Sec-Fetch-Site": "same-site"}, 403},
		{"rebound name reads", "GET", "evil.example:48620", nil, 403},
		{"lookalike name", "GET", "127.0.0.1.evil.example", nil, 403},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			r := httptest.NewRequest(tt.method, "/api/tasks", nil)
			r.Host = tt.host
			for k, v := range tt.headers {
				r.Header.Set(k, v)
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			if w.Code != tt.want {
				t.Errorf("status = %d, want %d", w.Code, tt.want)
			}
		})
	}
}
